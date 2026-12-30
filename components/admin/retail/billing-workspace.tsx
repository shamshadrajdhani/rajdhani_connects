'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, LayoutGrid, Loader2, Minus, Package, Plus, ReceiptText, Search, Trash2, UserPlus, X } from 'lucide-react'
import { createInvoiceAction, deleteBillDraftAction, saveBillDraftAction, saveCustomerAction } from '@/app/admin/(panel)/retail-actions'
import { computeInvoiceTotals, formatINR } from '@/lib/retail/money'
import { billingUnitsFor, computeLine, areaRateFor } from '@/lib/retail/units'
import { PAYMENT_METHOD_LABELS, UNIT_LABELS, isPaymentMethod, type CategoryCard, type CustomerRecord, type PackSpec, type PaymentMethod, type PricingUnit, type RetailProduct } from '@/lib/retail/types'
import { sellableKey } from '@/lib/retail/estimate'
import { parseBillingCommand, type BillingCommand } from '@/lib/voice/commands'
import { speakHindi } from '@/lib/voice/use-speech'
import { NumberPad } from './number-pad'
import { VoiceButton } from './voice-button'
import { SectionCard, inputCls, primaryBtn, secondaryBtn } from './form-ui'
import { BottomSheet } from './bottom-sheet'

type BillStep = 'pick' | 'qty' | 'customer' | 'pay'

const BILL_STEPS: { id: BillStep; label: string; title: string }[] = [
  { id: 'pick', label: 'सामान चुनें', title: 'कौन सा सामान चाहिए?' },
  { id: 'qty', label: 'मात्रा और भाव', title: 'मात्रा और भाव देखें' },
  { id: 'customer', label: 'ग्राहक और बिल', title: 'ग्राहक और बिल का हिसाब' },
  { id: 'pay', label: 'भुगतान', title: 'भुगतान और पुष्टि' },
]

interface BillLine {
  key: string
  productKey: string
  productId: number
  variantId: number | null
  name: string
  hindiName: string | null
  imageUrl: string | null
  quantity: number
  /** What was typed, so "2." and "2.50" survive while editing. */
  quantityText: string
  unit: PricingUnit
  pricingUnit: PricingUnit
  rate: number
  spec: PackSpec
  stockQty: number
  taxRatePct: number
  amountPaise: number
  pieces: number | null
  coverageSqft: number | null
  error: string | null
}

export interface SavedDraft {
  draftKey: string
  customerId: number | null
  items: { productId: number; variantId: number | null; quantity: number; unit: PricingUnit }[]
  discount: { type: 'amount' | 'percent'; value: number } | null
  received: number
  charges?: {loading:number;unloading:number;transport:number}
  paymentMethod: string
  payments?: { method: PaymentMethod; amount: number }[]
  notes: string | null
}

type CustomerLite = Pick<CustomerRecord, 'id' | 'name' | 'mobile'>

type PendingChoice =
  | { kind: 'product'; keys: string[]; quantity: number | null; unit: PricingUnit | null }
  | { kind: 'customer'; ids: number[] }

function lineFrom(product: RetailProduct, quantity: number, unit: PricingUnit, defaultTaxRatePct: number | null, keySuffix: number): BillLine {
  const spec: PackSpec = {
    pricingUnit: product.pricingUnit,
    sizeWidthFt: product.sizeWidthFt,
    sizeHeightFt: product.sizeHeightFt,
    areaBilling: product.areaBilling,
    areaRateSqft: product.areaRateSqft,
    piecesPerBox: product.piecesPerBox,
    coveragePerBoxSqft: product.coveragePerBoxSqft,
    tileWidthMm: product.tileWidthMm,
    tileHeightMm: product.tileHeightMm,
  }
  const computed = computeLine(spec, product.sellingPrice, quantity, unit)
  const taxRatePct = defaultTaxRatePct == null ? 0 : product.taxRatePct || defaultTaxRatePct
  return {
    key: `${sellableKey(product)}::${unit}::${keySuffix}`,
    productKey: sellableKey(product),
    productId: product.id,
    variantId: product.variantId ?? null,
    name: product.name,
    hindiName: product.hindiName,
    imageUrl: product.imageUrl || product.categoryImage || null,
    quantity,
    quantityText: String(quantity),
    unit,
    pricingUnit: product.pricingUnit,
    rate: product.sellingPrice,
    spec,
    stockQty: product.stockQty,
    taxRatePct,
    amountPaise: computed.ok ? computed.amountPaise : 0,
    pieces: computed.ok ? computed.pieces : null,
    coverageSqft: computed.ok ? computed.coverageSqft : null,
    error: computed.ok ? ((computed.areaRate??product.sellingPrice) <= 0 ? 'इस प्रोडक्ट का भाव नहीं भरा है' : null) : `${computed.reason} — इकाई बदलें`,
  }
}

function recalc(line: BillLine, quantity: number, unit: PricingUnit, quantityText = String(quantity)): BillLine {
  const computed = computeLine(line.spec, line.rate, quantity, unit)
  return {
    ...line,
    quantity,
    quantityText,
    unit,
    amountPaise: computed.ok ? computed.amountPaise : 0,
    pieces: computed.ok ? computed.pieces : null,
    coverageSqft: computed.ok ? computed.coverageSqft : null,
    error: quantity <= 0 ? 'मात्रा भरें' : computed.ok ? ((computed.areaRate??line.rate) <= 0 ? 'इस प्रोडक्ट का भाव नहीं भरा है' : null) : `${computed.reason} — इकाई बदलें`,
  }
}

export function BillingWorkspace({
  products,
  categories,
  customers: initialCustomers,
  defaultTaxRatePct,
  defaultLoadingCharge=0,
  initialProductId = null,
  draft = null,
}: {
  products: RetailProduct[]
  categories: (Pick<CategoryCard, 'id' | 'slug' | 'name' | 'hindiName'> & { imageUrl?: string | null })[]
  customers: CustomerLite[]
  /** Null when the shop does not charge GST. */
  defaultTaxRatePct: number | null
  defaultLoadingCharge?: number
  initialProductId?: number | null
  draft?: SavedDraft | null
}) {
  const router = useRouter()
  const taxEnabled = defaultTaxRatePct != null
  // Parents that have variants are sold through the variant cards, so hide the plain parent.
  const sellable = useMemo(() => products.filter((p) => !(p.variantId == null && (p.variantCount ?? 0) > 0)), [products])
  const sellableByKey = useMemo(() => new Map(sellable.map((p) => [sellableKey(p), p])), [sellable])

  const [customerList, setCustomerList] = useState<CustomerLite[]>(initialCustomers)
  const [customer, setCustomer] = useState<CustomerLite | null>(() => initialCustomers.find((c) => c.id === draft?.customerId) ?? null)
  const [lines, setLines] = useState<BillLine[]>(() =>
    (draft?.items ?? []).flatMap((item, i) => {
      const product = products.find((p) => p.id === item.productId && (p.variantId ?? null) === item.variantId)
      return product ? [lineFrom(product, item.quantity, item.unit, defaultTaxRatePct, -1 - i)] : []
    }),
  )
  const [discount, setDiscount] = useState<{ type: 'amount' | 'percent'; value: string }>(draft?.discount ? { type: draft.discount.type, value: String(draft.discount.value) } : { type: 'amount', value: '' })
  const [chargeText,setChargeText]=useState({loading:String(draft?.charges?.loading??defaultLoadingCharge),unloading:String(draft?.charges?.unloading??0),transport:String(draft?.charges?.transport??0)})
  const charges={loading:Number(chargeText.loading)||0,unloading:Number(chargeText.unloading)||0,transport:Number(chargeText.transport)||0}
  const validCharges=Object.values(charges).every(n=>Number.isFinite(n)&&n>=0&&n<=1000000)
  const [received, setReceived] = useState(draft?.received ? String(draft.received) : '')
  const [method, setMethod] = useState<PaymentMethod>(isPaymentMethod(draft?.paymentMethod) ? draft.paymentMethod : 'cash')
  const [split, setSplit] = useState(Boolean(draft?.payments?.length))
  const [parts, setParts] = useState<Partial<Record<PaymentMethod, string>>>(() => Object.fromEntries((draft?.payments ?? []).map((p) => [p.method, String(p.amount)])))
  const [notes, setNotes] = useState(draft?.notes ?? '')
  const [padOpen, setPadOpen] = useState(false)
  const missingFromDraft = (draft?.items.length ?? 0) - (draft?.items.filter((i) => products.some((p) => p.id === i.productId && (p.variantId ?? null) === i.variantId)).length ?? 0)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null)
  const [activeLineKey, setActiveLineKey] = useState<string | null>(null)
  const [heard, setHeard] = useState('')
  const [reply, setReply] = useState('')
  const [pending, setPending] = useState<PendingChoice | null>(null)
  const [newCustomerName, setNewCustomerName] = useState('')
  const [newCustomerMobile, setNewCustomerMobile] = useState('')
  const [showNewCustomer, setShowNewCustomer] = useState(false)
  const [customerQuery, setCustomerQuery] = useState('')
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const keySeq = useRef(0)
  const idempotencyKey = useRef('')
  const initialized = useRef(false)

  useEffect(() => {
    idempotencyKey.current = draft?.draftKey ?? (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `bill-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  }, [draft?.draftKey])

  const say = useCallback((text: string) => {
    setReply(text)
    speakHindi(text)
  }, [])

  const addProduct = useCallback(
    (product: RetailProduct, quantity: number, unit: PricingUnit, announce = true) => {
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setReply('मात्रा ठीक नहीं है')
        return
      }
      const suffix = ++keySeq.current
      const fresh = lineFrom(product, quantity, unit, defaultTaxRatePct, suffix)
      if (fresh.error && fresh.amountPaise === 0) {
        setReply(fresh.error)
        speakHindi(fresh.error)
        return
      }
      setLines((prev) => {
        const existing = prev.find((l) => l.productKey === fresh.productKey && l.unit === unit)
        if (existing) {
          const updated = recalc(existing, Math.round((existing.quantity + quantity) * 1000) / 1000, unit)
          setActiveLineKey(updated.key)
          return prev.map((l) => (l.key === existing.key ? updated : l))
        }
        setActiveLineKey(fresh.key)
        return [...prev, fresh]
      })
      if (announce) say(`${product.hindiName || product.name} — ${quantity} ${UNIT_LABELS[unit].hi} जोड़ दिया`)
    },
    [defaultTaxRatePct, say],
  )

  const addByKey = useCallback(
    (key: string, quantity: number, unit: PricingUnit | null) => {
      const product = sellableByKey.get(key) ?? products.find((p) => sellableKey(p) === key)
      if (!product) {
        setReply('यह सामान सूची में नहीं मिला')
        return
      }
      if (product.variantId == null && (product.variantCount ?? 0) > 0) {
        const variantKeys = products.filter((p) => p.id === product.id && p.variantId != null).map((p) => sellableKey(p))
        if (variantKeys.length > 0) {
          setPending({ kind: 'product', keys: variantKeys, quantity, unit })
          setReply('इस सामान की कई नाप हैं — सही नाप चुनें')
          speakHindi('इस सामान की कई नाप हैं — सही नाप चुनें')
          return
        }
      }
      addProduct(product, quantity, unit ?? product.pricingUnit)
    },
    [addProduct, products, sellableByKey],
  )

  // Prefill from "बिल बनाओ" button on a product card.
  useEffect(() => {
    if (initialized.current || !initialProductId) return
    initialized.current = true
    const match = products.find((p) => p.id === initialProductId && p.variantId == null)
    if (match) {
      if ((match.variantCount ?? 0) > 0) {
        const variantKeys = products.filter((p) => p.id === match.id && p.variantId != null).map((p) => sellableKey(p))
        if (variantKeys.length > 0) setPending({ kind: 'product', keys: variantKeys, quantity: 1, unit: null })
      } else {
        addProduct(match, 1, match.pricingUnit, false)
      }
    }
  }, [addProduct, initialProductId, products])

  const linesPaise = lines.map((l) => ({ amountPaise: l.amountPaise, taxRatePct: l.taxRatePct }))
  const discountNumber = Number(discount.value) || 0
  const splitPayments = (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => ({ method: m, amount: Math.round((Number(parts[m]) || 0) * 100) / 100 })).filter((p) => p.amount > 0)
  const receivedNumber = split ? Math.round(splitPayments.reduce((sum, p) => sum + p.amount, 0) * 100) / 100 : Number(received) || 0
  const totals = computeInvoiceTotals({
    charges,
    lines: linesPaise,
    discount: discountNumber > 0 ? { type: discount.type, value: discountNumber } : null,
    received: receivedNumber,
    taxEnabled,
  })
  const hasLineErrors = lines.some((l) => Boolean(l.error))
  const canFinalize = validCharges && lines.length > 0 && !hasLineErrors && !saving && receivedNumber * 100 <= totals.totalPaise + 0.001 && (!split || Object.values(parts).every((v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0)))

  const applyCustomer = useCallback((id: number) => {
    const found = customerList.find((c) => c.id === id) ?? initialCustomers.find((c) => c.id === id)
    if (found) {
      setCustomer(found)
      setCustomerPickerOpen(false)
    }
  }, [customerList, initialCustomers])

  const handleCommand = useCallback(
    (command: BillingCommand, raw: string) => {
      switch (command.type) {
        case 'add_item': {
          if (command.customerId) applyCustomer(command.customerId)
          addByKey(command.variantId ? `${command.productId}:${command.variantId}` : String(command.productId), command.quantity, command.unit)
          break
        }
        case 'choose_product':
          setPending({ kind: 'product', keys: command.productIds, quantity: command.quantity, unit: command.unit })
          say(command.say)
          break
        case 'set_customer':
          applyCustomer(command.customerId)
          say(command.say)
          break
        case 'choose_customer':
          setPending({ kind: 'customer', ids: command.customerIds })
          say(command.say)
          break
        case 'new_customer':
          setNewCustomerName(command.name)
          setNewCustomerMobile(command.mobile ?? '')
          setShowNewCustomer(true)
          say(command.say)
          break
        case 'discount': {
          if (command.percent > 0) setDiscount({ type: 'percent', value: String(command.percent) })
          else setDiscount({ type: 'amount', value: String(command.amount) })
          say(command.say)
          break
        }
        case 'payment':
          setReceived(String(command.amount))
          say(command.say)
          break
        case 'udhar':
          say(command.say)
          break
        case 'remove_last': {
          setLines((prev) => {
            if (prev.length === 0) return prev
            const next = prev.slice(0, -1)
            setActiveLineKey(next[next.length - 1]?.key ?? null)
            return next
          })
          say(command.say)
          break
        }
        case 'clear_bill':
          setLines([])
          setDiscount({ type: 'amount', value: '' })
          setReceived('')
          setActiveLineKey(null)
          setPending(null)
          say(command.say)
          break
        case 'set_quantity': {
          setLines((prev) => {
            if (prev.length === 0) return prev
            const targetId = command.productId
            let idx = -1
            if (targetId != null) {
              for (let i = prev.length - 1; i >= 0; i--) {
                if (prev[i].productId === targetId && (command.variantId == null || prev[i].variantId === command.variantId)) {
                  idx = i
                  break
                }
              }
            }
            if (idx === -1) idx = command.productId == null ? prev.length - 1 : -1
            if (idx === -1) {
              setReply('यह सामान बिल में नहीं है')
              return prev
            }
            const line = prev[idx]
            const unit = command.unit ?? line.unit
            const updated = recalc(line, command.quantity, unit)
            setActiveLineKey(updated.key)
            return prev.map((l, i) => (i === idx ? updated : l))
          })
          say(command.say)
          break
        }
        case 'finalize_bill':
          if (lines.length === 0) {
            setReply('पहले सामान जोड़ें')
            speakHindi('पहले सामान जोड़ें')
          } else {
            setConfirming(true)
            say(command.say)
          }
          break
        case 'clarify':
        case 'unknown':
          say(command.say)
          break
        default:
          break
      }
      setHeard(raw)
    },
    [addByKey, applyCustomer, lines.length, say],
  )

  function saveNewCustomer() {
    const name = newCustomerName.trim()
    if (name.length < 2) {
      setReply('ग्राहक का नाम लिखें')
      return
    }
    setSaving(true)
    void saveCustomerAction({ name, mobile: newCustomerMobile || null })
      .then((result) => {
        if (!result.ok) {
          setReply(result.error)
          speakHindi(result.error)
          return
        }
        const created: CustomerLite = { id: Number(result.id), name: String(result.name ?? name), mobile: newCustomerMobile || null }
        setCustomerList((prev) => [...prev, created])
        setCustomer(created)
        setShowNewCustomer(false)
        setNewCustomerName('')
        setNewCustomerMobile('')
        say(`${created.name} ग्राहक जोड़ दिया`)
      })
      .finally(() => setSaving(false))
  }

  function updateLine(key: string, quantity: number, unit: PricingUnit, text?: string) {
    setLines((prev) => prev.map((l) => (l.key === key ? recalc(l, quantity, unit, text) : l)))
  }

  function typeQuantity(line: BillLine, text: string) {
    if (!/^\d{0,8}\.?\d{0,3}$/.test(text)) return
    updateLine(line.key, Number(text) || 0, line.unit, text)
  }

  function saveDraft() {
    if (lines.length === 0) return setReply('पहले सामान जोड़ें')
    if (lines.some((l) => l.quantity <= 0)) return setReply('हर सामान की मात्रा भरें')
    setSaving(true)
    setSubmitError(null)
    void saveBillDraftAction({
      draftKey: idempotencyKey.current,
      customerId: customer?.id ?? null,
      items: lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, unit: l.unit })),
      discount: discountNumber > 0 ? { type: discount.type, value: discountNumber } : null,
      received: receivedNumber,
      charges,
      paymentMethod: method,
      payments: split ? splitPayments : undefined,
      notes: notes || null,
    })
      .then((result) => {
        if (!result.ok) return setSubmitError(result.error)
        speakHindi('अधूरा बिल रख लिया')
        router.push('/admin/bills')
      })
      .catch(() => setSubmitError('इंटरनेट नहीं है। बिल यहीं है, फिर दबाएं'))
      .finally(() => setSaving(false))
  }

  function discardDraft() {
    if (!draft) return
    setSaving(true)
    void deleteBillDraftAction(draft.draftKey).then(() => router.push('/admin/bills')).finally(() => setSaving(false))
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key))
  }

  function finalize() {
    if (!canFinalize) return
    setSaving(true)
    setSubmitError(null)
    void createInvoiceAction({
      idempotencyKey: idempotencyKey.current,
      customerId: customer?.id ?? null,
      customerName: customer?.name ?? null,
      customerMobile: customer?.mobile ?? null,
      items: lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, unit: l.unit })),
      discount: discountNumber > 0 ? { type: discount.type, value: discountNumber } : null,
      received: receivedNumber,
      charges,
      paymentMethod: method,
      payments: split ? splitPayments : undefined,
      notes: notes || null,
      expectedTotalPaise: totals.totalPaise,
    })
      .then((result) => {
        if (!result.ok) {
          setSubmitError(result.error)
          speakHindi(result.error)
          return
        }
        speakHindi(`बिल बन गया ${result.invoiceNumber}`)
        router.push(`/admin/bills/${result.id}`)
      })
      .catch(() => {
        // Same key on retry, so a bill that did reach the server is not made twice.
        setSubmitError('इंटरनेट नहीं है। फिर दबाएं, बिल दो बार नहीं बनेगा')
        speakHindi('इंटरनेट नहीं है, फिर दबाएं')
      })
      .finally(() => setSaving(false))
  }

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    return sellable.filter((p) => {
      if (categoryFilter != null && p.categoryId !== categoryFilter) return false
      if (!term) return true
      const haystack = [p.name, p.hindiName, p.aliases, p.brand, p.variantLabel].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(term)
    })
  }, [categoryFilter, search, sellable])

  const filteredCustomers = useMemo(() => {
    const term = customerQuery.trim().toLowerCase()
    if (!term) return customerList.slice(0, 12)
    return customerList.filter((c) => c.name.toLowerCase().includes(term) || (c.mobile ?? '').includes(term)).slice(0, 12)
  }, [customerList, customerQuery])

  const pendingProducts = pending?.kind === 'product' ? pending.keys.map((k) => sellableByKey.get(k) ?? products.find((p) => sellableKey(p) === k)).filter(Boolean) as RetailProduct[] : []
  const pendingCustomers = pending?.kind === 'customer' ? pending.ids.map((id) => customerList.find((c) => c.id === id) ?? initialCustomers.find((c) => c.id === id)).filter(Boolean) as CustomerLite[] : []

  const [step, setStep] = useState<BillStep>(() => (lines.length > 0 ? 'qty' : 'pick'))
  const [summaryOpen, setSummaryOpen] = useState(false)
  const inBill = new Map<string, number>()
  for (const l of lines) inBill.set(l.productKey, (inBill.get(l.productKey) ?? 0) + 1)
  const stepIndex = BILL_STEPS.findIndex((s) => s.id === step)
  const nextStep = BILL_STEPS[stepIndex + 1]
  const prevStep = BILL_STEPS[stepIndex - 1]
  const goTo = (id: BillStep) => {
    setStep(id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const askConfirm = () => {
    if (lines.length === 0) return setReply('पहले सामान जोड़ें')
    setSummaryOpen(false)
    setConfirming(true)
  }

  const finalizeBlock = (
    <div className="flex flex-col gap-2">
      {submitError ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-3 py-2 text-[13.5px] font-bold text-lux-rose">{submitError}</p> : null}
      {hasLineErrors ? (
        <p role="alert" className="rounded-2xl bg-lux-amber-soft px-3 py-2 text-[13.5px] font-bold text-lux-amber">
          {'कुछ सामान में गलती है — '}
          <button type="button" onClick={() => { setSummaryOpen(false); goTo('qty') }} className="underline">
            मात्रा देखें
          </button>
        </p>
      ) : null}
      <button type="button" disabled={!canFinalize} onClick={askConfirm} className={`${primaryBtn} min-h-16 w-full text-[18px]`}>
        <Check className="size-6" aria-hidden="true" /> बिल पक्का करें
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={saveDraft} disabled={saving || lines.length === 0} className="min-h-12 flex-1 rounded-2xl border border-lux-line bg-lux-card text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft disabled:opacity-50">
          बाद के लिए रखें
        </button>
        {draft ? (
          <button type="button" onClick={discardDraft} disabled={saving} className="min-h-12 rounded-2xl px-4 text-[15px] font-bold text-lux-rose hover:bg-lux-rose-soft">
            हटाएं
          </button>
        ) : null}
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 pb-24 xl:pb-0">
      <header className="flex flex-col gap-1">
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">{draft ? 'अधूरा बिल' : 'नया बिल'} · चरण {stepIndex + 1} / 4</p>
        <h1 className="text-balance text-[28px] font-extrabold leading-tight tracking-tight text-lux-ink sm:text-3xl">{BILL_STEPS[stepIndex].title}</h1>
        {missingFromDraft > 0 ? <p role="alert" className="text-[14px] font-bold text-lux-rose">{missingFromDraft} सामान अब दुकान की सूची में नहीं है, इसलिए हट गया</p> : null}
      </header>

      <nav aria-label="बिल के चरण">
        <ol className="grid grid-cols-4 gap-1.5 rounded-[22px] border border-lux-line bg-lux-card p-1.5">
          {BILL_STEPS.map((s, i) => {
            const current = s.id === step
            const done = i < stepIndex
            return (
              <li key={s.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => goTo(s.id)}
                  aria-current={current ? 'step' : undefined}
                  className={
                    current
                      ? 'flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-2xl bg-lux-violet-strong px-1 text-lux-card'
                      : 'flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 text-lux-muted hover:bg-lux-canvas'
                  }
                >
                  <span
                    className={
                      current
                        ? 'flex size-6 items-center justify-center rounded-full bg-lux-gold-bright text-[12px] font-extrabold text-lux-ink'
                        : done
                          ? 'flex size-6 items-center justify-center rounded-full bg-lux-green text-lux-card'
                          : 'flex size-6 items-center justify-center rounded-full bg-lux-canvas text-[12px] font-extrabold text-lux-ink'
                    }
                    aria-hidden="true"
                  >
                    {done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="w-full text-balance text-center text-[12px] font-bold leading-tight sm:text-[13px]">{s.label}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="rounded-[24px] border border-lux-line bg-lux-card p-2.5">
            <VoiceButton primary review onTranscript={(text) => handleCommand(parseBillingCommand(text, { products, customers: customerList }), text)} label="बोलकर बिल बनाएं" hint="जैसे: रमेश ने सौ स्क्वायर फीट व्हाइट मार्बल लिया" compact />
            {heard || reply ? (
              <div aria-live="polite" className="mt-2 flex flex-col gap-0.5 rounded-2xl bg-lux-canvas px-4 py-2.5 text-[14px]">
                {heard ? <p className="text-lux-muted"><span className="font-bold text-lux-ink">आपने कहा:</span> {heard}</p> : null}
                {reply ? <p className="font-semibold text-lux-ink">{reply}</p> : null}
              </div>
            ) : null}
          </div>

          {pending ? (
            <SectionCard title={pending.kind === 'product' ? 'सही सामान चुनें' : 'सही ग्राहक चुनें'} className="border-2 border-lux-gold" action={<button type="button" onClick={() => setPending(null)} className="min-h-11 rounded-full px-3 text-[13px] font-bold text-lux-muted hover:bg-lux-canvas">बंद करें</button>}>
              {pending.kind === 'product' ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {pendingProducts.map((p) => (
                    <button
                      key={sellableKey(p)}
                      type="button"
                      onClick={() => {
                        const choice = pending
                        setPending(null)
                        addProduct(p, choice.quantity ?? 1, choice.unit ?? p.pricingUnit)
                      }}
                      className="flex flex-col overflow-hidden rounded-2xl border border-lux-line bg-lux-card text-left hover:border-lux-gold"
                    >
                      <ProductImage src={p.imageUrl || p.categoryImage} className="aspect-[4/3] w-full" />
                      <span className="flex flex-col gap-0.5 p-2.5">
                        <span className="line-clamp-2 text-[14px] font-bold leading-snug text-lux-ink">{p.hindiName || p.name}{p.variantLabel ? ` — ${p.variantLabel}` : ''}</span>
                        <span className="text-[12.5px] font-semibold text-lux-muted">{p.sellingPrice > 0 ? `${formatINR(areaRateFor(p,p.sellingPrice)??p.sellingPrice)} / ${UNIT_LABELS[areaRateFor(p,p.sellingPrice)!=null?'sqft':p.pricingUnit].short}` : 'भाव सेट नहीं है'}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {pendingCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        applyCustomer(c.id)
                        setPending(null)
                      }}
                      className="flex min-h-16 items-center gap-3 rounded-2xl border border-lux-line px-4 text-left hover:border-lux-gold"
                    >
                      <Initials name={c.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-lux-ink">{c.name}</span>
                        <span className="block text-[12.5px] text-lux-muted">{c.mobile || 'मोबाइल नहीं'}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </SectionCard>
          ) : null}

          {step === 'pick' ? (
            <section aria-label="सामान चुनें" className="flex flex-col gap-3">
              <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1" role="group" aria-label="श्रेणी">
                <CategoryTile label="सभी" image={null} active={categoryFilter == null} onClick={() => setCategoryFilter(null)} />
                {categories.map((c) => (
                  <CategoryTile key={c.id} label={c.hindiName || c.name} image={c.imageUrl ?? null} active={categoryFilter === c.id} onClick={() => setCategoryFilter(c.id)} />
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-lux-muted" aria-hidden="true" />
                <input className={inputCls + ' pl-12'} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="नाम लिखें: मार्बल, टाइल, एडहेसिव…" aria-label="सामान खोजें" />
              </div>
              {filteredProducts.length === 0 ? (
                <p className="rounded-[24px] border border-dashed border-lux-line bg-lux-card px-4 py-8 text-center text-[15px] text-lux-muted">
                  {'कोई सामान नहीं मिला। '}
                  <Link href="/admin/products/new" className="font-bold text-lux-violet underline">नया सामान जोड़ें</Link>
                </p>
              ) : (
                <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-4">
                  {filteredProducts.map((p) => {
                    const inThisBill = (inBill.get(sellableKey(p)) ?? 0) > 0
                    const name = `${p.hindiName || p.name}${p.variantLabel ? ` — ${p.variantLabel}` : ''}`
                    return (
                      <li key={sellableKey(p)} className="min-w-0">
                        <button
                          type="button"
                          onClick={() => addProduct(p, 1, p.pricingUnit)}
                          aria-label={`${name} बिल में जोड़ें`}
                          className={
                            inThisBill
                              ? 'flex size-full flex-col overflow-hidden rounded-[22px] border-2 border-lux-violet bg-lux-card text-left transition-transform active:scale-[0.98]'
                              : 'flex size-full flex-col overflow-hidden rounded-[22px] border border-lux-line bg-lux-card text-left transition-transform hover:border-lux-gold active:scale-[0.98]'
                          }
                        >
                          <span className="relative block">
                            <ProductImage src={p.imageUrl || p.categoryImage} className="aspect-[4/3] w-full" />
                            <span className={p.stockQty <= 0 ? 'absolute left-2 top-2 rounded-full bg-lux-rose px-2 py-0.5 text-[11px] font-bold text-lux-card' : 'absolute left-2 top-2 rounded-full bg-lux-card/95 px-2 py-0.5 text-[11px] font-bold text-lux-ink'}>
                              {p.stockQty <= 0 ? 'स्टॉक खत्म' : `स्टॉक ${p.stockQty}`}
                            </span>
                            {inThisBill ? (
                              <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-lux-violet-strong px-2 py-0.5 text-[11px] font-bold text-lux-card">
                                <Check className="size-3" aria-hidden="true" /> बिल में
                              </span>
                            ) : null}
                          </span>
                          <span className="flex flex-1 flex-col gap-1 p-3">
                            <span className="line-clamp-2 text-[15px] font-extrabold leading-snug text-lux-ink">{name}</span>
                            {p.sellingPrice > 0 ? (
                              <span className="text-[16px] font-extrabold tabular-nums text-lux-ink">
                                {formatINR(areaRateFor(p,p.sellingPrice)??p.sellingPrice)} <span className="text-[12px] font-semibold text-lux-muted">/ {UNIT_LABELS[areaRateFor(p,p.sellingPrice)!=null?'sqft':p.pricingUnit].short}</span>
                              </span>
                            ) : (
                              <span className="text-[13px] font-bold text-lux-amber">भाव सेट नहीं है</span>
                            )}
                            <span className="mt-auto inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-lux-canvas text-[13.5px] font-bold text-lux-ink">
                              <Plus className="size-4" aria-hidden="true" /> {inThisBill ? 'और जोड़ें' : 'जोड़ें'}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          ) : null}

          {step === 'qty' ? (
            <SectionCard title="बिल का सामान" subtitle={lines.length === 0 ? 'अभी कोई सामान नहीं जुड़ा' : `${lines.length} प्रकार का सामान — मात्रा और इकाई देखें`}>
              {lines.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lux-line px-4 py-8 text-center">
                  <Package className="size-8 text-lux-muted" aria-hidden="true" />
                  <p className="text-[15px] text-lux-muted">अभी बिल खाली है</p>
                  <button type="button" onClick={() => goTo('pick')} className={secondaryBtn}>सामान चुनें</button>
                </div>
              ) : (
                <ul className="flex flex-col gap-3">
                  {lines.map((line) => {
                    const unitOptions = billingUnitsFor(line.spec)
                    const active = line.key === activeLineKey
                    return (
                      <li
                        key={line.key}
                        onClick={() => setActiveLineKey(line.key)}
                        className={active ? 'rounded-[22px] border-2 border-lux-violet bg-lux-violet-soft/40 p-3' : 'rounded-[22px] border border-lux-line p-3'}
                      >
                        <div className="flex items-start gap-3">
                          <ProductImage src={line.imageUrl} className="size-16 shrink-0 rounded-xl" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[16px] font-extrabold leading-snug text-lux-ink">{line.hindiName || line.name}</span>
                            <span className="mt-0.5 block text-[12.5px] font-semibold text-lux-muted">
                              भाव {formatINR(areaRateFor(line.spec,line.rate)??line.rate)} / {areaRateFor(line.spec,line.rate)!=null?'वर्ग फुट':UNIT_LABELS[line.pricingUnit].hi}
                              {line.pieces != null ? ` · ${Math.round(line.pieces)} नग` : ''}
                              {line.coverageSqft != null ? ` · ${Math.round(line.coverageSqft * 100) / 100} वर्ग फुट` : ''}
                            </span>
                            <span className="mt-1 block text-[20px] font-extrabold tabular-nums text-lux-ink">{formatINR(line.amountPaise / 100)}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              removeLine(line.key)
                            }}
                            aria-label={`${line.hindiName || line.name} हटाएं`}
                            className="inline-flex size-12 shrink-0 items-center justify-center rounded-full text-lux-rose hover:bg-lux-rose-soft"
                          >
                            <Trash2 className="size-5" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => updateLine(line.key, Math.max(0.5, Math.round((line.quantity - 1) * 1000) / 1000), line.unit)} className="inline-flex size-12 items-center justify-center rounded-2xl border border-lux-line bg-lux-card text-lux-ink hover:bg-lux-canvas" aria-label="मात्रा कम करें">
                            <Minus className="size-5" aria-hidden="true" />
                          </button>
                          <input
                            className="h-12 w-24 rounded-2xl border border-lux-line bg-lux-card px-3 text-center text-[20px] font-extrabold tabular-nums text-lux-ink focus:border-lux-violet focus:outline-none focus:ring-4 focus:ring-lux-violet/15"
                            inputMode="decimal"
                            value={line.quantityText}
                            aria-label={`${line.hindiName || line.name} की मात्रा`}
                            onChange={(e) => typeQuantity(line, e.target.value)}
                          />
                          <button type="button" onClick={() => updateLine(line.key, Math.round((line.quantity + 1) * 1000) / 1000, line.unit)} className="inline-flex size-12 items-center justify-center rounded-2xl border border-lux-line bg-lux-card text-lux-ink hover:bg-lux-canvas" aria-label="मात्रा बढ़ाएं">
                            <Plus className="size-5" aria-hidden="true" />
                          </button>
                          <select
                            className="h-12 min-w-28 flex-1 rounded-2xl border border-lux-line bg-lux-card px-3 text-[15px] font-bold text-lux-ink focus:border-lux-violet focus:outline-none"
                            value={line.unit}
                            aria-label="इकाई"
                            onChange={(e) => updateLine(line.key, line.quantity, e.target.value as PricingUnit)}
                          >
                            {unitOptions.map((u) => (
                              <option key={u} value={u}>{UNIT_LABELS[u].hi}</option>
                            ))}
                          </select>
                        </div>
                        <button type="button" onClick={() => setPadOpen((v) => !(v && active))} aria-expanded={active && padOpen} className="mt-2 min-h-12 w-full rounded-2xl bg-lux-canvas text-[14.5px] font-bold text-lux-ink">
                          {active && padOpen ? 'नंबर बंद करें' : 'नंबर दबाकर मात्रा'}
                        </button>
                        {active && padOpen ? <div className="mt-2"><NumberPad value={line.quantityText} onChange={(v) => typeQuantity(line, v)} /></div> : null}
                        {line.quantity > 0 && line.unit === line.pricingUnit && line.quantity > line.stockQty ? <p className="mt-2 text-[13px] font-bold text-lux-amber">स्टॉक में सिर्फ {line.stockQty} है</p> : null}
                        {line.error ? <p role="alert" className="mt-2 text-[13px] font-bold text-lux-rose">{line.error}</p> : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </SectionCard>
          ) : null}

          {step === 'customer' ? (
            <>
              <SectionCard title="ग्राहक" subtitle="नाम या मोबाइल से चुनें — या बिना ग्राहक के बिल बनाएं">
                {customer ? (
                  <div className="flex items-center gap-3 rounded-2xl bg-lux-violet-soft px-4 py-3">
                    <Initials name={customer.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px] font-extrabold text-lux-ink">{customer.name}</span>
                      <span className="block text-[13px] font-semibold text-lux-muted">{customer.mobile || 'मोबाइल नहीं'}</span>
                    </span>
                    <button type="button" onClick={() => setCustomer(null)} className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-lux-card px-4 text-[14px] font-bold text-lux-ink">
                      <X className="size-4" aria-hidden="true" /> बदलें
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-lux-muted" aria-hidden="true" />
                        <input
                          className={inputCls + ' pl-12'}
                          value={customerQuery}
                          onChange={(e) => {
                            setCustomerQuery(e.target.value)
                            setCustomerPickerOpen(true)
                          }}
                          onFocus={() => setCustomerPickerOpen(true)}
                          placeholder="ग्राहक का नाम या मोबाइल"
                          aria-label="ग्राहक खोजें"
                        />
                      </div>
                      <button type="button" onClick={() => setShowNewCustomer(true)} className="inline-flex min-h-14 shrink-0 items-center gap-1.5 rounded-2xl border border-lux-line bg-lux-card px-4 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft">
                        <UserPlus className="size-5" aria-hidden="true" /> नया
                      </button>
                    </div>
                    {customerPickerOpen ? (
                      <ul className="max-h-72 overflow-y-auto rounded-2xl border border-lux-line">
                        {filteredCustomers.length === 0 ? (
                          <li className="px-4 py-3 text-[14px] text-lux-muted">कोई ग्राहक नहीं मिला — “नया” दबाकर जोड़ें</li>
                        ) : (
                          filteredCustomers.map((c) => (
                            <li key={c.id} className="border-b border-lux-line last:border-0">
                              <button type="button" onClick={() => applyCustomer(c.id)} className="flex min-h-16 w-full items-center gap-3 px-4 text-left hover:bg-lux-gold-soft/60">
                                <Initials name={c.name} />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[15px] font-bold text-lux-ink">{c.name}</span>
                                  <span className="block text-[12.5px] text-lux-muted">{c.mobile || 'मोबाइल नहीं'}</span>
                                </span>
                              </button>
                            </li>
                          ))
                        )}
                      </ul>
                    ) : null}
                  </div>
                )}
                {showNewCustomer ? (
                  <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-dashed border-lux-line bg-lux-canvas p-3 sm:flex-row">
                    <input className={inputCls} value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} placeholder="नाम" aria-label="नए ग्राहक का नाम" />
                    <input className={inputCls} inputMode="numeric" value={newCustomerMobile} onChange={(e) => setNewCustomerMobile(e.target.value)} placeholder="मोबाइल (10 अंक)" aria-label="नए ग्राहक का मोबाइल" />
                    <button type="button" onClick={saveNewCustomer} disabled={saving} className={primaryBtn + ' shrink-0'}>
                      सेव करें
                    </button>
                  </div>
                ) : null}
              </SectionCard>

              <SectionCard title="बिल का हिसाब">
                <dl className="flex flex-col gap-3 text-[15px]">
                  <div className="flex justify-between"><dt className="font-semibold text-lux-muted">सामान का कुल</dt><dd className="font-extrabold tabular-nums text-lux-ink">{formatINR(totals.subtotalPaise / 100)}</dd></div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="font-semibold text-lux-muted">डिस्काउंट</dt>
                    <dd className="flex items-center gap-2">
                      <div className="flex rounded-2xl bg-lux-canvas p-1" role="group" aria-label="डिस्काउंट का प्रकार">
                        <button type="button" onClick={() => setDiscount((d) => ({ ...d, type: 'amount' }))} aria-pressed={discount.type === 'amount'} className={discount.type === 'amount' ? 'min-h-11 min-w-11 rounded-xl bg-lux-violet-strong px-3 text-[14px] font-bold text-lux-card' : 'min-h-11 min-w-11 rounded-xl px-3 text-[14px] font-bold text-lux-muted'}>₹</button>
                        <button type="button" onClick={() => setDiscount((d) => ({ ...d, type: 'percent' }))} aria-pressed={discount.type === 'percent'} className={discount.type === 'percent' ? 'min-h-11 min-w-11 rounded-xl bg-lux-violet-strong px-3 text-[14px] font-bold text-lux-card' : 'min-h-11 min-w-11 rounded-xl px-3 text-[14px] font-bold text-lux-muted'}>%</button>
                      </div>
                      <input className="h-12 w-28 rounded-2xl border border-lux-line bg-lux-card px-3 text-right text-[17px] font-extrabold tabular-nums text-lux-ink focus:border-lux-violet focus:outline-none" inputMode="decimal" value={discount.value} onChange={(e) => setDiscount((d) => ({ ...d, value: e.target.value }))} placeholder="0" aria-label="डिस्काउंट" />
                    </dd>
                  </div>
                  {(['loading','transport','unloading'] as const).map(k=><label key={k} className="flex items-center justify-between gap-2 font-bold">{k==='loading'?'लोडिंग':k==='transport'?'ट्रांसपोर्ट':'उतराई'} (₹)<input type="number" min="0" max="1000000" step="0.01" className="h-12 w-28 rounded-2xl border border-lux-line px-3 text-right" value={chargeText[k]} onChange={e=>setChargeText(prev=>({...prev,[k]:e.target.value}))}/></label>)}
                  {taxEnabled && totals.taxPaise > 0 ? <div className="flex justify-between"><dt className="font-semibold text-lux-muted">GST</dt><dd className="font-extrabold tabular-nums text-lux-ink">{formatINR(totals.taxPaise / 100)}</dd></div> : null}
                  <div className="flex items-baseline justify-between rounded-2xl bg-lux-violet-strong px-4 py-4 text-lux-card">
                    <dt className="text-[17px] font-extrabold">कुल बिल</dt>
                    <dd className="text-[32px] font-extrabold leading-none tabular-nums tracking-tight">{formatINR(totals.totalPaise / 100)}</dd>
                  </div>
                </dl>
              </SectionCard>
            </>
          ) : null}

          {step === 'pay' ? (
            <SectionCard title="पैसे कितने मिले?" subtitle={`कुल बिल ${formatINR(totals.totalPaise / 100)}`}>
              <div className="flex flex-col gap-4">
                <button type="button" onClick={() => setSplit((v) => !v)} className="min-h-12 rounded-2xl border border-lux-line font-bold text-lux-ink">{split ? 'एक तरीके से भुगतान' : 'अलग-अलग तरीके से भुगतान'}</button>
                {split ? <div className="grid gap-2">
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => <label key={m} className="flex items-center justify-between gap-3"><span className="font-bold text-lux-ink">{PAYMENT_METHOD_LABELS[m]}</span><input type="number" min="0" step="0.01" inputMode="decimal" value={parts[m] ?? ''} onChange={(e) => setParts((p) => ({ ...p, [m]: e.target.value }))} className="min-h-12 w-36 rounded-xl border border-lux-line px-3 text-right" /></label>)}
                  <p className="font-bold">कुल जमा: {formatINR(receivedNumber)}</p>
                </div> : <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[14px] font-bold text-lux-ink">अभी जमा हुए</span>
                  <input className="h-16 w-full rounded-2xl border border-lux-line bg-lux-card px-4 text-right text-[28px] font-extrabold tabular-nums text-lux-ink focus:border-lux-violet focus:outline-none focus:ring-4 focus:ring-lux-violet/15" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} placeholder="0" />
                </label>
                <div className="flex flex-wrap gap-2">
                  {[500, 1000, 2000, 5000].map((n) => (
                    <button key={n} type="button" onClick={() => setReceived((r) => String((Number(r) || 0) + n))} className="min-h-12 rounded-2xl border border-lux-line bg-lux-card px-4 text-[15px] font-bold tabular-nums text-lux-ink hover:bg-lux-gold-soft">+₹{n}</button>
                  ))}
                  <button type="button" onClick={() => setReceived(String(totals.totalPaise / 100))} className="min-h-12 rounded-2xl bg-lux-green-soft px-4 text-[15px] font-bold text-lux-green">पूरा जमा</button>
                  <button type="button" onClick={() => setReceived('')} className="min-h-12 rounded-2xl px-4 text-[15px] font-bold text-lux-muted hover:bg-lux-canvas">साफ</button>
                </div>
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1.5 text-[14px] font-bold text-lux-ink">पैसे कैसे मिले?</legend>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMethod(m)}
                        aria-pressed={method === m}
                        className={method === m ? 'flex min-h-14 items-center justify-center gap-1.5 rounded-2xl bg-lux-violet-strong px-2 text-[15px] font-bold text-lux-card' : 'flex min-h-14 items-center justify-center rounded-2xl border border-lux-line bg-lux-card px-2 text-[15px] font-bold text-lux-ink hover:bg-lux-canvas'}
                      >
                        {method === m ? <Check className="size-4" aria-hidden="true" /> : null}
                        {PAYMENT_METHOD_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </fieldset></>}
                {receivedNumber * 100 > totals.totalPaise + 0.001 ? <p role="alert" className="font-bold text-lux-rose">जमा राशि बिल से अधिक है</p> : null}
                <div className={totals.balancePaise > 0 ? 'flex items-center justify-between rounded-2xl bg-lux-rose-soft px-4 py-3' : 'flex items-center justify-between rounded-2xl bg-lux-green-soft px-4 py-3'}>
                  <span className="text-[15px] font-bold text-lux-ink">{totals.balancePaise > 0 ? 'बाकी (उधार)' : 'पूरा पैसा मिल गया'}</span>
                  <span className={totals.balancePaise > 0 ? 'text-[24px] font-extrabold tabular-nums text-lux-rose' : 'text-[24px] font-extrabold tabular-nums text-lux-green'}>{formatINR(totals.balancePaise / 100)}</span>
                </div>
                <div className="xl:hidden">{finalizeBlock}</div>
              </div>
            </SectionCard>
          ) : null}

          <div className="flex gap-2">
            {prevStep ? (
              <button type="button" onClick={() => goTo(prevStep.id)} className={`${secondaryBtn} min-h-14 flex-1`}>
                <ArrowLeft className="size-5" aria-hidden="true" /> {prevStep.label}
              </button>
            ) : null}
            {nextStep ? (
              <button type="button" onClick={() => goTo(nextStep.id)} className={`${primaryBtn} flex-1`}>
                {nextStep.label} <ArrowRight className="size-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <aside aria-label="बिल का सार" className="hidden xl:block">
          <div className="sticky top-28 flex flex-col gap-4 rounded-[28px] border border-lux-line bg-lux-card p-5 shadow-[0_18px_44px_-28px_rgba(28,32,84,0.5)]">
            <h2 className="text-[18px] font-extrabold text-lux-ink">बिल का सार</h2>
            <BillSummary lines={lines} customerName={customer?.name ?? null} totals={totals} onEdit={() => goTo('qty')} />
            {finalizeBlock}
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 px-3 pb-2 xl:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-2 rounded-[22px] bg-lux-violet-strong p-2 pl-4 text-lux-card shadow-[0_18px_40px_-16px_rgba(28,32,84,0.7)]">
          <button type="button" onClick={() => setSummaryOpen(true)} className="flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center text-left">
            <span className="flex items-center gap-1 text-[12px] font-semibold text-lux-card/75">
              <ReceiptText className="size-3.5" aria-hidden="true" /> {lines.length} सामान · बिल देखें
            </span>
            <span className="text-[22px] font-extrabold leading-tight tabular-nums">{formatINR(totals.totalPaise / 100)}</span>
          </button>
          {nextStep ? (
            <button type="button" onClick={() => goTo(nextStep.id)} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-lux-gold-bright px-4 text-[15px] font-bold text-lux-ink">
              आगे <ArrowRight className="size-5" aria-hidden="true" />
            </button>
          ) : (
            <button type="button" disabled={!canFinalize} onClick={askConfirm} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-lux-gold-bright px-4 text-[15px] font-bold text-lux-ink disabled:opacity-50">
              <Check className="size-5" aria-hidden="true" /> पक्का करें
            </button>
          )}
        </div>
      </div>

      <BottomSheet open={summaryOpen} title="बिल का सार" onClose={() => setSummaryOpen(false)} footer={finalizeBlock}>
        <BillSummary
          lines={lines}
          customerName={customer?.name ?? null}
          totals={totals}
          onEdit={() => {
            setSummaryOpen(false)
            goTo('qty')
          }}
        />
      </BottomSheet>

      {confirming ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-lux-ink/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="confirm-bill-title">
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] bg-lux-card shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-lux-line p-5">
              <div>
                <h2 id="confirm-bill-title" className="text-[22px] font-extrabold text-lux-ink">बिल पक्का करें?</h2>
                <p className="mt-0.5 text-[14px] text-lux-muted">{customer ? customer.name : 'सामान्य ग्राहक'} · {lines.length} प्रकार का सामान</p>
              </div>
              <button type="button" onClick={() => setConfirming(false)} className="inline-flex size-12 items-center justify-center rounded-full text-lux-muted hover:bg-lux-canvas" aria-label="बंद करें">
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <ul className="mb-4 flex flex-col gap-1.5 text-[14.5px]">
                {lines.map((l) => (
                  <li key={l.key} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate font-semibold text-lux-ink">{l.hindiName || l.name} <span className="text-lux-muted">· {l.quantity} {UNIT_LABELS[l.unit].short}</span></span>
                    <span className="shrink-0 font-bold tabular-nums text-lux-ink">{formatINR(l.amountPaise / 100)}</span>
                  </li>
                ))}
              </ul>
              <dl className="flex flex-col gap-1.5 rounded-2xl bg-lux-canvas p-4 text-[15px]">
                <div className="flex justify-between"><dt className="text-lux-muted">कुल</dt><dd className="tabular-nums font-bold text-lux-ink">{formatINR(totals.totalPaise / 100)}</dd></div>
                <div className="flex justify-between"><dt className="text-lux-muted">जमा ({split ? 'मिश्रित' : PAYMENT_METHOD_LABELS[method]})</dt><dd className="tabular-nums font-bold text-lux-ink">{formatINR(totals.receivedPaise / 100)}</dd></div>
                <div className="flex justify-between"><dt className="font-bold text-lux-ink">बाकी</dt><dd className={totals.balancePaise > 0 ? 'tabular-nums font-extrabold text-lux-rose' : 'tabular-nums font-extrabold text-lux-green'}>{formatINR(totals.balancePaise / 100)}</dd></div>
              </dl>
              <label className="mt-4 flex flex-col gap-1.5">
                <span className="text-[14px] font-bold text-lux-ink">नोट (वैकल्पिक)</span>
                <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="जैसे: रमेश का नया मकान" />
              </label>
              {submitError ? <p role="alert" className="mt-3 rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{submitError}</p> : null}
            </div>
            <div className="flex flex-col gap-2 border-t border-lux-line p-4 sm:flex-row">
              <button type="button" onClick={finalize} disabled={saving} className={`${primaryBtn} min-h-16 flex-1 bg-lux-gold-bright text-lux-ink hover:bg-lux-gold-bright`}>
                {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Check className="size-5" aria-hidden="true" />}
                {saving ? 'बिल बन रहा है…' : 'हाँ, बिल बनाओ'}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={saving} className="inline-flex min-h-14 items-center justify-center rounded-2xl border border-lux-line px-6 text-[16px] font-bold text-lux-ink">
                वापस
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ProductImage({ src, className }: { src?: string | null; className?: string }) {
  if (!src) {
    return (
      <span className={`flex items-center justify-center bg-lux-canvas text-lux-muted ${className ?? ''}`}>
        <Package className="size-7" aria-hidden="true" />
      </span>
    )
  }
  return <img src={src} alt="" loading="lazy" className={`bg-lux-canvas object-cover ${className ?? ''}`} />
}

function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => Array.from(p)[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-lux-violet-strong text-[15px] font-extrabold text-lux-gold-bright" aria-hidden="true">
      {letters}
    </span>
  )
}

function CategoryTile({ label, image, active, onClick }: { label: string; image: string | null; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        active
          ? 'flex w-28 shrink-0 flex-col overflow-hidden rounded-[20px] border-2 border-lux-violet-strong bg-lux-violet-strong text-lux-card'
          : 'flex w-28 shrink-0 flex-col overflow-hidden rounded-[20px] border border-lux-line bg-lux-card text-lux-ink hover:border-lux-gold'
      }
    >
      {image ? (
        <img src={image} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
      ) : (
        <span className={active ? 'flex aspect-[4/3] w-full items-center justify-center bg-lux-violet text-lux-gold-bright' : 'flex aspect-[4/3] w-full items-center justify-center bg-lux-canvas text-lux-gold'}>
          <LayoutGrid className="size-7" aria-hidden="true" />
        </span>
      )}
      <span className="block truncate px-2 py-2 text-center text-[13.5px] font-bold">{label}</span>
    </button>
  )
}

function BillSummary({
  lines,
  customerName,
  totals,
  onEdit,
}: {
  lines: BillLine[]
  customerName: string | null
  totals: ReturnType<typeof computeInvoiceTotals>
  onEdit: () => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[14px] font-bold text-lux-muted">{customerName ?? 'सामान्य ग्राहक'} · {lines.length} सामान</p>
        {lines.length > 0 ? (
          <button type="button" onClick={onEdit} className="min-h-11 shrink-0 rounded-full px-3 text-[13.5px] font-bold text-lux-violet hover:bg-lux-violet-soft">
            बदलें
          </button>
        ) : null}
      </div>
      {lines.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी बिल खाली है</p>
      ) : (
        <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-3">
              <ProductImage src={l.imageUrl} className="size-11 shrink-0 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-bold text-lux-ink">{l.hindiName || l.name}</span>
                <span className="block text-[12.5px] font-semibold tabular-nums text-lux-muted">{l.quantity} {UNIT_LABELS[l.unit].short}</span>
              </span>
              <span className={l.error ? 'shrink-0 text-[14.5px] font-extrabold tabular-nums text-lux-rose' : 'shrink-0 text-[14.5px] font-extrabold tabular-nums text-lux-ink'}>{formatINR(l.amountPaise / 100)}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="flex flex-col gap-1.5 rounded-2xl bg-lux-canvas p-4 text-[14.5px]">
        <div className="flex items-baseline justify-between"><dt className="text-lux-muted">कुल बिल</dt><dd className="text-[22px] font-extrabold tabular-nums text-lux-ink">{formatINR(totals.totalPaise / 100)}</dd></div>
        <div className="flex justify-between"><dt className="text-lux-muted">जमा</dt><dd className="font-bold tabular-nums text-lux-ink">{formatINR(totals.receivedPaise / 100)}</dd></div>
        <div className="flex justify-between"><dt className="font-bold text-lux-ink">बाकी</dt><dd className={totals.balancePaise > 0 ? 'font-extrabold tabular-nums text-lux-rose' : 'font-extrabold tabular-nums text-lux-green'}>{formatINR(totals.balancePaise / 100)}</dd></div>
      </dl>
    </div>
  )
}
