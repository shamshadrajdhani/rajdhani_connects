'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ChevronDown, Copy, FileText, House, Layers, Loader2, MessageCircleQuestion, Plus, Save, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { convertProjectAction, saveHouseProjectAction } from '@/app/admin/(panel)/retail-actions'
import {
  buildBudgetOptions, computeEstimate, makeSpace, ROOM_PRESETS,
  type BudgetTier, type EstimateConfig, type RoomType, type SpaceDeduction, type SpaceInput,
} from '@/lib/retail/estimate'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, UNIT_LABELS, type PaymentMethod, type RetailProduct } from '@/lib/retail/types'
import { formatIstDate } from '@/lib/retail/dates'
import { parseHouseDescription } from '@/lib/voice/house'
import { speakHindi } from '@/lib/voice/use-speech'
import { GuidedQuestions } from './guided-questions'
import { ProductPhoto, ProductPhotoPicker as ProductSelect } from './product-photo-picker'
import { VoiceButton } from './voice-button'
import { SectionCard, Field, goldBtn, inputCls, primaryBtn, selectCls, secondaryBtn, textareaCls } from './form-ui'

interface CustomerLite { id: number; name: string; mobile: string | null }

const ESTIMATOR_STEPS = ['मकान की जानकारी', 'कमरे और जगहें', 'नाप बताएं', 'टाइल या मार्बल', 'पूरा हिसाब', 'ग्राहक और कोटेशन']
const ROOM_PHOTOS: Partial<Record<RoomType, string>> = {
  bedroom: '/images/rooms/bedroom.png',
  living: '/images/rooms/living.png',
  kitchen: '/images/rooms/kitchen.png',
  bathroom: '/images/rooms/bathroom.png',
  balcony: '/images/rooms/balcony.png',
  porch: '/images/rooms/porch.png',
  parking: '/images/rooms/parking.png',
  staircase: '/images/rooms/staircase.png',
}
const VISUAL_ROOM_LABELS: Partial<Record<RoomType, string>> = { living: 'ड्राइंग रूम' }

function RoomThumb({ type, className }: { type: RoomType; className?: string }) {
  const src = ROOM_PHOTOS[type]
  if (!src) {
    return (
      <span className={cn('flex items-center justify-center bg-lux-violet-soft text-lux-violet', className)} aria-hidden="true">
        <House className="size-1/2" />
      </span>
    )
  }
  return <img src={src} alt="" className={cn('object-cover', className)} />
}

export interface EstimatorInitial {
  id: number
  projectNumber: string
  title: string
  customerId: number | null
  customerName: string | null
  customerMobile: string | null
  siteLocation: string | null
  houseLengthFt: number | null
  houseWidthFt: number | null
  floors: number
  wastagePct: number
  status: string
  convertedInvoiceId: number | null
  createdAt?: string
  spaces: SpaceInput[]
}

const ROOM_TYPE_KEYS = Object.keys(ROOM_PRESETS) as RoomType[]
const QUICK_ROOMS: RoomType[] = ['bedroom', 'living', 'kitchen', 'bathroom', 'balcony', 'porch', 'parking', 'staircase', 'other']
const FLOOR_NAMES = ['ग्राउंड', 'पहली मंज़िल', 'दूसरी मंज़िल', 'तीसरी मंज़िल']
const floorName = (n: number) => FLOOR_NAMES[n] ?? `मंज़िल ${n}`
const TIER_LABEL: Record<BudgetTier, string> = { budget: 'सस्ता', standard: 'बीच का', premium: 'बढ़िया' }
const numOr = (v: string, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function SmallNumber({ label, value, onChange, step = 1, min = 0 }: { label: string; value: number; onChange: (value: number) => void; step?: number; min?: number }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[12.5px] font-bold text-lux-ink">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        className="h-12 w-full rounded-2xl border border-lux-line bg-lux-card px-3 text-[16px] font-bold tabular-nums text-lux-ink outline-none focus:border-lux-violet"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(numOr(e.target.value, 0))}
      />
    </label>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] font-bold text-lux-ink">
      <input type="checkbox" className="size-5 accent-lux-ink" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function EstimatorWorkspace({
  products,
  config,
  customers,
  initial,
  reviseIssued = false,
}: {
  products: RetailProduct[]
  config: EstimateConfig
  customers: CustomerLite[]
  initial?: EstimatorInitial | null
  reviseIssued?: boolean
}) {
  const router = useRouter()
  // Variants are listed as their own sellable items, so hide their plain parent.
  const catalog = useMemo(() => products.filter((p) => !(p.variantId == null && (p.variantCount ?? 0) > 0)), [products])
  const seq = useRef(0)
  const newId = () => `r${Date.now().toString(36)}${++seq.current}`

  const [projectId, setProjectId] = useState<number | null>(initial?.id ?? null)
  const [projectNumber, setProjectNumber] = useState(initial?.projectNumber ?? '')
  const [convertedInvoiceId, setConvertedInvoiceId] = useState<number | null>(initial?.convertedInvoiceId ?? null)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [customerId, setCustomerId] = useState(initial?.customerId ? String(initial.customerId) : '')
  const [customerName, setCustomerName] = useState(initial?.customerName ?? '')
  const [customerMobile, setCustomerMobile] = useState(initial?.customerMobile ?? '')
  const [siteLocation, setSiteLocation] = useState(initial?.siteLocation ?? '')
  const [houseLengthFt, setHouseLengthFt] = useState(initial?.houseLengthFt != null ? String(initial.houseLengthFt) : '')
  const [houseWidthFt, setHouseWidthFt] = useState(initial?.houseWidthFt != null ? String(initial.houseWidthFt) : '')
  const [floors, setFloors] = useState(String(initial?.floors ?? 1))
  const [wastagePct, setWastagePct] = useState(String(initial?.wastagePct ?? config.wastagePct))
  const [spaces, setSpaces] = useState<SpaceInput[]>(initial?.spaces ?? [])
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const lastDescription = useRef('')
  const [heard, setHeard] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState<'draft' | 'quotation' | null>(null)
  const [received, setReceived] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [converting, setConverting] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [adhesiveProductId, setAdhesiveProductId] = useState(config.adhesiveProductId ? String(config.adhesiveProductId) : '')
  const [groutProductId, setGroutProductId] = useState(config.groutProductId ? String(config.groutProductId) : '')
  const [adhesiveCoverage, setAdhesiveCoverage] = useState(String(config.adhesiveBagCoverageSqft))
  const [groutJointMm, setGroutJointMm] = useState(String(config.groutJointMm))
  const [guideOpen, setGuideOpen] = useState(false)
  const [activeFloor, setActiveFloor] = useState(0)
  const [step, setStep] = useState(initial?.spaces?.length ? 4 : 0)
  const floorCount = Math.max(1, Math.round(numOr(floors, 1)), ...spaces.map((s) => s.floorNo + 1))

  const effectiveConfig: EstimateConfig = useMemo(
    () => ({
      ...config,
      wastagePct: Math.max(0, Math.min(30, numOr(wastagePct, config.wastagePct))),
      adhesiveBagCoverageSqft: Math.max(1, numOr(adhesiveCoverage, config.adhesiveBagCoverageSqft)),
      groutJointMm: Math.max(0, numOr(groutJointMm, config.groutJointMm)),
      adhesiveProductId: adhesiveProductId ? Number(adhesiveProductId) : null,
      groutProductId: groutProductId ? Number(groutProductId) : null,
    }),
    [adhesiveCoverage, adhesiveProductId, config, groutJointMm, groutProductId, wastagePct],
  )

  const result = useMemo(() => computeEstimate(spaces, catalog, effectiveConfig), [catalog, effectiveConfig, spaces])
  const hasProducts = catalog.length > 0
  const options = useMemo(() => (spaces.length > 0 ? buildBudgetOptions(spaces, catalog, effectiveConfig) : []), [catalog, effectiveConfig, spaces])

  const say = useCallback((text: string) => {
    setReply(text)
    speakHindi(text)
  }, [])

  const updateSpace = useCallback((id: string, patch: Partial<SpaceInput>) => {
    setSpaces((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }, [])

  const updateDeduction = useCallback((spaceId: string, index: number, patch: Partial<SpaceDeduction>) => {
    setSpaces((prev) => prev.map((s) => (s.id === spaceId ? { ...s, deductions: s.deductions.map((d, i) => (i === index ? { ...d, ...patch } : d)) } : s)))
  }, [])

  const applyParsed = useCallback(
    (text: string) => {
      const normalized = text.trim().toLowerCase().replace(/[।!?.,\s]+/g, ' ')
      if (normalized === lastDescription.current) {
        say('यह विवरण पहले जुड़ चुका है। नया कमरा जोड़ने के लिए कॉपी या कमरा जोड़ें दबाएं।')
        return
      }
      const parsed = parseHouseDescription(text, `v${crypto.randomUUID().slice(0, 16)}`)
      const correcting = /(?:नहीं|नही|\bnot\b)/i.test(text)
      if (correcting) {
        const next = parsed.spaces[0]
        const candidates = next ? spaces.filter((s) => s.type === next.type && (activeSpaceId ? s.id === activeSpaceId : true)) : []
        if (parsed.spaces.length !== 1 || candidates.length !== 1) { say('जिस कमरे की नाप बदलनी है, उसे खोलें और फिर पूरी सही नाप बोलें।'); return }
        const target = candidates[0]
        if (target.type === 'staircase') { say('सीढ़ी की नाप खोलकर सही करें।'); return }
        setSpaces((prev) => prev.map((s) => s.id === target.id ? { ...s, lengthFt: next.lengthFt, widthFt: next.widthFt, assumed: next.assumed } : s))
        lastDescription.current = normalized
        setDescription('')
        say('कमरे की नाप बदल दी — एक बार जांचें।')
        return
      }
      if (!parsed.matched) {
        say(parsed.warnings[0] ?? 'कमरों की जानकारी नहीं मिली — फिर से बोलिए')
        return
      }
      if (parsed.houseLengthFt !== null && spaces.length > 0 && parsed.spaces.length > 0) {
        say('इस प्रोजेक्ट में कमरे पहले से हैं। पूरी नाप दोबारा जोड़ने के बजाय कमरे अलग से जोड़ें या बदलें।')
        return
      }
      lastDescription.current = normalized
      if (parsed.houseLengthFt != null) setHouseLengthFt(String(parsed.houseLengthFt))
      if (parsed.houseWidthFt != null) setHouseWidthFt(String(parsed.houseWidthFt))
      if (parsed.spaces.length > 0) {
        setSpaces((prev) => [...prev, ...parsed.spaces])
        setActiveFloor(parsed.spaces[0].floorNo)
      }
      // Cleared once used, so speaking again adds only the new rooms.
      setDescription('')
      const msg = `${parsed.spaces.length} जगह जुड़ गईं${parsed.warnings.length > 0 ? ' — ' + parsed.warnings.join(' · ') : ''}`
      say(msg)
    },
    [say, spaces, activeSpaceId],
  )

  const addRoom = useCallback((type: RoomType) => {
    const space = { ...makeSpace(type, { id: newId(), lengthFt: undefined, widthFt: undefined, assumed: true }), floorNo: activeFloor }
    setSpaces((prev) => [...prev, space])
    setActiveSpaceId(space.id)
  }, [activeFloor])

  function copySpace(space: SpaceInput, patch: Partial<SpaceInput>): SpaceInput {
    return { ...structuredClone(space), id: newId(), ...patch }
  }

  function duplicateFloor() {
    const target = floorCount
    const copies = spaces.filter((s) => s.floorNo === activeFloor && s.type !== 'porch' && s.type !== 'parking').map((s) => copySpace(s, { floorNo: target }))
    if (copies.length === 0) return
    setSpaces((prev) => [...prev, ...copies])
    setFloors(String(target + 1))
    setActiveFloor(target)
    say(`${floorName(target)} जोड़ दी`)
  }

  function duplicateSpace(space: SpaceInput) {
    const copy = copySpace(space, { name: `${space.name} (कॉपी)` })
    setSpaces((prev) => [...prev, copy])
    setActiveSpaceId(copy.id)
  }

  function removeSpace(id: string) {
    setSpaces((prev) => prev.filter((s) => s.id !== id))
    if (activeSpaceId === id) setActiveSpaceId(null)
  }

  function selectCustomer(id: string) {
    setCustomerId(id)
    const found = customers.find((c) => String(c.id) === id)
    if (found) {
      setCustomerName(found.name)
      setCustomerMobile(found.mobile ?? '')
    }
  }

  const payload = useMemo(
    () => ({
      id: projectId ?? undefined,
      reviseIssued,
      title: title.trim() || (customerName ? `${customerName} का मकान` : 'मकान का हिसाब'),
      customerId: customerId ? Number(customerId) : null,
      customerName: customerName || null,
      customerMobile: customerMobile || null,
      siteLocation: siteLocation || null,
      houseLengthFt: houseLengthFt ? numOr(houseLengthFt, 0) : null,
      houseWidthFt: houseWidthFt ? numOr(houseWidthFt, 0) : null,
      floors: Math.min(20, floorCount),
      wastagePct: effectiveConfig.wastagePct,
      config: {
        adhesiveProductId: effectiveConfig.adhesiveProductId,
        groutProductId: effectiveConfig.groutProductId,
        adhesiveBagCoverageSqft: effectiveConfig.adhesiveBagCoverageSqft,
        groutJointMm: effectiveConfig.groutJointMm,
      },
      spaces,
    }),
    [customerId, customerMobile, customerName, effectiveConfig, floorCount, houseLengthFt, houseWidthFt, projectId, reviseIssued, siteLocation, spaces, title],
  )

  function save(status: 'draft' | 'quotation') {
    setError(null)
    setNotice(null)
    if (spaces.length === 0) {
      setError('पहले कमरा जोड़ें या माइक दबाकर मकान बताइए')
      return
    }
    setSaving(status)
    void saveHouseProjectAction({ ...payload, status })
      .then((res) => {
        if (!res.ok) {
          setError(res.error)
          return
        }
        const id = Number(res.id)
        setProjectId(id)
        setProjectNumber(String(res.projectNumber ?? projectNumber))
        setNotice(status === 'quotation' ? `कोटेशन ${res.projectNumber} सेव हो गया` : `ड्राफ्ट ${res.projectNumber} सेव हो गया`)
        if (status === 'quotation') router.replace(`/admin/estimator/${id}/quotation`)
        else if (!initial?.id || reviseIssued) router.replace(`/admin/estimator/${id}`)
        else router.refresh()
      })
      .catch(() => setError('हिसाब सेव नहीं हुआ। इंटरनेट जांचें और फिर कोशिश करें।'))
      .finally(() => setSaving(null))
  }

  function convert() {
    setError(null)
    setNotice(null)

    if (result.totals.totalCostPaise <= 0) {
      setError('पहले सामान चुनें — तभी बिल बनेगा')
      return
    }
    setConverting(true)
    // What is on screen is saved first, then billed; the server refuses if its total differs.
    void saveHouseProjectAction({ ...payload, status: 'quotation' })
      .then((saved) => {
        if (!saved.ok) return saved
        // Intentional revision or new issue has its own identity; retries open the issued copy.
        router.replace(`/admin/estimator/${saved.id}/quotation`)
        setProjectId(Number(saved.id))
        setProjectNumber(String(saved.projectNumber))
        return convertProjectAction({ id: saved.id, received: numOr(received, 0), paymentMethod: method, expectedTotalPaise: result.totals.totalCostPaise })
      })
      .then((res) => {
        if (!res.ok) {
          setError(res.error)
          speakHindi(res.error)
          return
        }
        setConvertedInvoiceId(Number(res.invoiceId))
        speakHindi(`बिल बन गया ${res.invoiceNumber}`)
        router.push(`/admin/bills/${res.invoiceId}`)
      })
      .catch(() => setError('बिल की स्थिति जांचें, फिर दोबारा कोशिश करें।'))
      .finally(() => setConverting(false))
  }

  const wastagePresets: { label: string; value: number }[] = [
    { label: 'साधारण 5%', value: 5 },
    { label: 'सामान्य 8%', value: 8 },
    { label: 'तिरछा 12%', value: 12 },
    { label: 'कठिन 15%', value: 15 },
  ]

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">मकान का पूरा हिसाब · House Estimator</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">मकान बताइए, सामान का हिसाब पाइए</h1>
        {projectId ? (
          <p className="text-[14px] font-semibold text-lux-muted">
            {projectNumber} · {initial?.createdAt ? formatIstDate(initial.createdAt) : 'अभी सेव'}
            {convertedInvoiceId ? (
              <>
                {' · '}
                <a href={`/admin/bills/${convertedInvoiceId}`} className="font-bold text-lux-violet underline">बिल देखें</a>
              </>
            ) : null}
          </p>
        ) : null}
      </header>

      <nav aria-label="हिसाब के कदम" className="flex flex-col gap-3">
        <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {ESTIMATOR_STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={step === i ? 'step' : undefined}
                className={cn(
                  'flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-center text-[12.5px] font-bold leading-tight transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet',
                  step === i ? 'bg-lux-violet-strong text-lux-card' : step > i ? 'bg-lux-violet-soft text-lux-ink' : 'border border-lux-line bg-lux-card text-lux-muted',
                )}
              >
                <span className="text-[15px] font-extrabold tabular-nums">{i + 1}</span>
                <span className="text-balance">{label}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="flex items-center justify-between gap-3 rounded-2xl bg-lux-card px-4 py-2.5 text-[14px] font-semibold text-lux-muted">
          <span>{spaces.length} जगह</span>
          <span>
            कुल अनुमान{' '}
            <span className="text-[17px] font-extrabold tabular-nums text-lux-ink">{formatINR(result.totals.totalCostPaise / 100)}</span>
          </span>
        </p>
      </nav>

      {/* Voice description */}
      <SectionCard className={cn('bg-lux-canvas', step !== 0 && 'hidden')}>
        <div className="flex flex-col gap-3">
          <VoiceButton
            primary
            review
            onTranscript={(text) => {
              setHeard(text)
              applyParsed(text)
            }}
            label="मकान के बारे में बोलिए"
            hint="जैसे: मकान चालीस फीट लंबा और पैंतालीस फीट चौड़ा है। इसमें बारह बाई बारह के दो कमरे हैं…"
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-lux-ink">या यहाँ लिखें / फिर से देखें</span>
            <textarea className={textareaCls} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="मकान चालीस फीट लंबा और पैंतालीस फीट चौड़ा है। इसमें बारह बाई बारह के दो कमरे हैं…" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => applyParsed(description)} disabled={!description.trim()} className={secondaryBtn}>लिखे हुए से हिसाब बनाओ</button>
            <button
              type="button"
              onClick={() => {
                setDescription('')
                setHeard('')
                setReply('')
              }}
              className="inline-flex min-h-12 items-center rounded-2xl px-4 text-[14px] font-bold text-lux-muted hover:bg-lux-card"
            >
              बोलना साफ करें
            </button>
          </div>
          {spaces.length > 0 ? (
            <button type="button" onClick={() => setGuideOpen(true)} className={goldBtn}>
              <MessageCircleQuestion className="size-6" aria-hidden="true" /> बाकी नाप एक-एक करके बताएं
            </button>
          ) : null}
          {heard || reply ? (
            <div aria-live="polite" className="flex flex-col gap-1 rounded-2xl bg-lux-card px-4 py-3 text-[14px]">
              {heard ? <p className="text-lux-muted"><span className="font-bold text-lux-ink">आपने कहा:</span> {heard}</p> : null}
              {reply ? <p className="font-semibold text-lux-ink">{reply}</p> : null}
            </div>
          ) : null}
          <p className="px-1 text-[11.5px] leading-relaxed text-lux-muted">नाप जो नहीं बोली गई वह अनुमानित लगती है और “अनुमानित नाप” का निशान दिखता है। हर कमरे को खोलकर ठीक किया जा सकता है।</p>
        </div>
      </SectionCard>

      <SectionCard title="मकान की नाप" subtitle="बाहर से पूरा मकान कितना बड़ा है" className={cn(step !== 0 && 'hidden')}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SmallNumber label="मकान की लंबाई (फुट)" value={numOr(houseLengthFt, 0)} onChange={(v) => setHouseLengthFt(v ? String(v) : '')} />
          <SmallNumber label="मकान की चौड़ाई (फुट)" value={numOr(houseWidthFt, 0)} onChange={(v) => setHouseWidthFt(v ? String(v) : '')} />
          <SmallNumber label="मंज़िलें" value={numOr(floors, 1)} onChange={(v) => setFloors(String(v))} min={1} />
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[12.5px] font-bold text-lux-ink">बर्बादी (wastage %)</span>
            <div className="flex gap-1.5">
              <input type="number" min={0} max={30} step={1} className="h-12 w-16 rounded-2xl border border-lux-line bg-lux-card px-3 text-[16px] font-bold tabular-nums text-lux-ink outline-none focus:border-lux-violet" value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} aria-label="बर्बादी प्रतिशत" />
              <select className={selectCls + ' h-12 flex-1 px-2 text-[12.5px]'} value="" onChange={(e) => e.target.value && setWastagePct(e.target.value)} aria-label="बर्बादी पहले से चुनें">
                <option value="">चुनें</option>
                {wastagePresets.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
          </label>
        </div>
        {numOr(houseLengthFt, 0) > 0 && numOr(houseWidthFt, 0) > 0 ? (
          <p className="mt-2 text-[12.5px] font-semibold text-lux-muted">मकान की बाहरी नाप: {houseLengthFt} × {houseWidthFt} फुट — यह सिर्फ़ जानकारी है, इसे फर्श में नहीं गिना जाता।</p>
        ) : null}
      </SectionCard>

      <div className="flex flex-col gap-5">
        {/* Spaces */}
        <div className={cn('flex min-w-0 flex-col gap-5', step !== 1 && step !== 2 && 'hidden')}>
          <SectionCard title={step === 1 ? 'कमरे और जगहें' : 'नाप बताएं'} subtitle={step === 1 ? 'फोटो पर दबाएं, वह जगह जुड़ जाएगी' : 'कमरे पर दबाकर लंबाई-चौड़ाई ठीक करें'}>
            <div className="no-scrollbar -mx-1 mb-3 flex gap-2 overflow-x-auto px-1" role="group" aria-label="मंज़िल">
              {Array.from({ length: floorCount }, (_, n) => (
                <button key={n} type="button" aria-pressed={activeFloor === n} onClick={() => setActiveFloor(n)} className={activeFloor === n ? 'min-h-12 shrink-0 rounded-full bg-lux-ink px-5 text-[14.5px] font-bold text-white' : 'min-h-12 shrink-0 rounded-full border border-lux-line bg-lux-card px-5 text-[14.5px] font-bold text-lux-ink'}>
                  {floorName(n)} <span className="tabular-nums opacity-70">{spaces.filter((s) => s.floorNo === n).length}</span>
                </button>
              ))}
              <button type="button" onClick={duplicateFloor} disabled={!spaces.some((s) => s.floorNo === activeFloor)} className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-lux-gold-soft px-5 text-[14.5px] font-bold text-lux-ink disabled:opacity-50">
                <Layers className="size-5" aria-hidden="true" /> ऊपर वैसी ही मंज़िल
              </button>
            </div>
            {step === 1 ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="जगह जोड़ें">
                {QUICK_ROOMS.map((type) => {
                  const count = spaces.filter((s) => s.floorNo === activeFloor && s.type === type).length
                  return (
                    <li key={type}>
                      <button
                        type="button"
                        onClick={() => addRoom(type)}
                        className="group flex w-full flex-col overflow-hidden rounded-3xl border border-lux-line bg-lux-card text-left transition-colors hover:border-lux-gold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet"
                      >
                        <span className="relative block aspect-[4/3] w-full overflow-hidden">
                          <RoomThumb type={type} className="size-full" />
                          {count > 0 ? (
                            <span className="absolute right-2 top-2 rounded-full bg-lux-ink px-2.5 py-0.5 text-[12.5px] font-extrabold tabular-nums text-lux-card">{count}</span>
                          ) : null}
                        </span>
                        <span className="flex min-h-12 items-center justify-between gap-2 px-3 py-2">
                          <span className="text-[15px] font-extrabold text-lux-ink">{VISUAL_ROOM_LABELS[type] ?? ROOM_PRESETS[type].hi}</span>
                          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-lux-gold-soft text-lux-ink" aria-hidden="true">
                            <Plus className="size-4" />
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : null}

            {spaces.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-lux-line px-4 py-8 text-center text-[15px] text-lux-muted">अभी कोई कमरा नहीं — ऊपर से जोड़ें या माइक दबाकर बोलिए</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {spaces.filter((s) => s.floorNo === activeFloor).map((space) => {
                  const comp = result.spaces.find((s) => s.id === space.id)
                  const open = step === 2 && activeSpaceId === space.id
                  const preset = ROOM_PRESETS[space.type]
                  return (
                    <li key={space.id} className={open ? 'rounded-[24px] border-2 border-lux-gold bg-lux-gold-soft/30' : 'rounded-[24px] border border-lux-line bg-lux-card'}>
                      <div className="flex items-center gap-2 p-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (step === 1) {
                              setActiveSpaceId(space.id)
                              setStep(2)
                              return
                            }
                            setActiveSpaceId(open ? null : space.id)
                          }}
                          aria-expanded={step === 2 ? open : undefined}
                          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <RoomThumb type={space.type} className="size-14 shrink-0 rounded-2xl" />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-[16px] font-extrabold text-lux-ink">{space.name}</span>
                              {space.assumed ? <span className="rounded-full bg-lux-amber-soft px-2.5 py-0.5 text-[11.5px] font-bold text-lux-amber">अनुमानित नाप</span> : null}
                            </span>
                            <span className="mt-0.5 block truncate text-[12.5px] font-semibold text-lux-muted">
                              {space.lengthFt} × {space.widthFt} फुट
                              {comp ? ` · फर्श ${Math.round(comp.floorAreaSqft)} वर्ग फुट` : ''}
                              {comp && comp.wallNetSqft > 0 ? ` · दीवार ${Math.round(comp.wallNetSqft)} वर्ग फुट` : ''}
                              {comp && comp.skirtingRft > 0 ? ` · स्कर्टिंग ${Math.round(comp.skirtingRft)} रनिंग फुट` : ''}
                            </span>
                          </span>
                          <ChevronDown className={open ? 'size-5 shrink-0 text-lux-gold transition-transform rotate-180' : 'size-5 shrink-0 text-lux-muted transition-transform'} aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => duplicateSpace(space)} aria-label={`${space.name} की कॉपी`} className="inline-flex size-11 items-center justify-center rounded-full text-lux-muted hover:bg-lux-card hover:text-lux-ink">
                          <Copy className="size-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => removeSpace(space.id)} aria-label={`${space.name} हटाएं`} className="inline-flex size-11 items-center justify-center rounded-full text-lux-rose hover:bg-lux-rose-soft">
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>

                      {open ? (
                        <div className="flex flex-col gap-4 border-t border-lux-line/70 p-4">
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Field label="नाम" className="col-span-2">
                              <input className={inputCls} value={space.name} onChange={(e) => updateSpace(space.id, { name: e.target.value })} />
                            </Field>
                            <Field label="किस तरह की जगह">
                              <select
                                className={selectCls}
                                value={space.type}
                                onChange={(e) => {
                                  const nextType = e.target.value as RoomType
                                  const next = makeSpace(nextType, { id: space.id, name: space.name, lengthFt: space.lengthFt, widthFt: space.widthFt, assumed: space.assumed })
                                  setSpaces((prev) => prev.map((s) => (s.id === space.id ? { ...next, floorNo: s.floorNo, sections: s.sections, floorProductId: s.floorProductId, wallProductId: s.wallProductId, skirtingProductId: s.skirtingProductId, counterProductId: s.counterProductId, backsplashProductId: s.backsplashProductId, deductions: s.deductions } : s)))
                                }}
                              >
                                {ROOM_TYPE_KEYS.map((key) => (
                                  <option key={key} value={key}>{ROOM_PRESETS[key].hi} ({ROOM_PRESETS[key].en})</option>
                                ))}
                              </select>
                            </Field>
                            <SmallNumber label="लंबाई (फुट)" value={space.lengthFt} onChange={(v) => updateSpace(space.id, { lengthFt: v, assumed: false })} />
                            <SmallNumber label="चौड़ाई (फुट)" value={space.widthFt} onChange={(v) => updateSpace(space.id, { widthFt: v, assumed: false })} />
                          </div>

                          {/* Floor */}
                          <div className="rounded-2xl bg-lux-card p-3">
                            <Toggle checked={space.floor} onChange={(v) => updateSpace(space.id, { floor: v })} label="फर्श पर टाइल / मार्बल" />
                            <details className="mt-2">
                              <summary className="min-h-11 cursor-pointer py-2.5 text-[14px] font-bold text-lux-violet">कमरा टेढ़ा या L आकार का है</summary>
                              <p className="text-[12.5px] text-lux-muted">L आकार: पूरी लंबाई-चौड़ाई भरें, फिर जो कोना नहीं है उसे “काटें”।</p>
                              <ul className="mt-2 flex flex-col gap-2">
                                {space.sections.map((sec, i) => {
                                  const patch = (p: Partial<typeof sec>) => updateSpace(space.id, { sections: space.sections.map((x, j) => (j === i ? { ...x, ...p } : x)) })
                                  return (
                                    <li key={i} className="grid grid-cols-[auto_1fr_1fr_auto] items-end gap-2">
                                      <button type="button" onClick={() => patch({ kind: sec.kind === 'cut' ? 'add' : 'cut' })} className={`h-12 rounded-2xl px-3 text-[13.5px] font-bold ${sec.kind === 'cut' ? 'bg-lux-rose-soft text-lux-rose' : 'bg-lux-green-soft text-lux-green'}`}>{sec.kind === 'cut' ? '− काटें' : '+ जोड़ें'}</button>
                                      <SmallNumber label="लंबाई" value={sec.lengthFt} onChange={(v) => patch({ lengthFt: v })} />
                                      <SmallNumber label="चौड़ाई" value={sec.widthFt} onChange={(v) => patch({ widthFt: v })} />
                                      <button type="button" aria-label="हिस्सा हटाएं" onClick={() => updateSpace(space.id, { sections: space.sections.filter((_, j) => j !== i) })} className="inline-flex size-12 items-center justify-center rounded-full text-lux-rose"><Trash2 className="size-5" aria-hidden="true" /></button>
                                    </li>
                                  )
                                })}
                              </ul>
                              <div className="mt-2 flex gap-2">
                                {(['cut', 'add'] as const).map((kind) => (
                                  <button key={kind} type="button" onClick={() => updateSpace(space.id, { sections: [...space.sections, { kind, lengthFt: 3, widthFt: 3 }] })} className={secondaryBtn}>{kind === 'cut' ? 'कोना काटें' : 'हिस्सा जोड़ें'}</button>
                                ))}
                              </div>
                              <label className="mt-3 flex items-center gap-3 text-[14px] font-bold text-lux-ink">इस कमरे की बर्बादी
                                <select className={`${selectCls} flex-1`} value={space.wastagePct ?? ''} onChange={(e) => updateSpace(space.id, { wastagePct: e.target.value === '' ? null : Number(e.target.value) })}>
                                  <option value="">पूरे मकान जैसी ({effectiveConfig.wastagePct}%)</option>
                                  {[5, 8, 10, 12, 15].map((n) => <option key={n} value={n}>{n}%</option>)}
                                </select>
                              </label>
                            </details>
                          </div>

                          {/* Wall */}
                          <div className="rounded-2xl bg-lux-card p-3">
                            <p className="text-[14px] font-bold text-lux-ink">दीवार पर टाइल</p>
                            <div className="mt-2 flex gap-1.5 rounded-2xl bg-lux-canvas p-1.5" role="group" aria-label="दीवार की टाइल">
                              {([
                                ['none', 'नहीं'],
                                ['partial', 'कुछ ऊँचाई तक'],
                                ['full', 'पूरी दीवार'],
                              ] as const).map(([mode, label]) => (
                                <button key={mode} type="button" aria-pressed={space.wallMode === mode} onClick={() => updateSpace(space.id, { wallMode: mode, wallHeightFt: mode === 'none' ? 0 : space.wallHeightFt || (mode === 'full' ? 10 : 2) })} className={space.wallMode === mode ? 'min-h-11 flex-1 rounded-xl bg-lux-ink px-3 text-[13.5px] font-bold text-white' : 'min-h-11 flex-1 rounded-xl px-3 text-[13.5px] font-bold text-lux-muted hover:text-lux-ink'}>
                                  {label}
                                </button>
                              ))}
                            </div>
                            {space.wallMode !== 'none' ? (
                              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <SmallNumber label="टाइल कितनी ऊँचाई तक (फुट)" value={space.wallHeightFt} onChange={(v) => updateSpace(space.id, { wallHeightFt: v })} step={0.5} />
                              </div>
                            ) : null}
                            {space.wallMode !== 'none' && space.type !== 'exterior' ? (
                              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="कौन सी दीवार">
                                {['लंबी 1', 'लंबी 2', 'छोटी 1', 'छोटी 2'].map((name, i) => (
                                  <button key={name} type="button" aria-pressed={space.wallSides[i]} onClick={() => updateSpace(space.id, { wallSides: space.wallSides.map((on, j) => (j === i ? !on : on)) as SpaceInput['wallSides'] })} className={space.wallSides[i] ? 'min-h-12 flex-1 rounded-2xl bg-lux-ink px-3 text-[13.5px] font-bold text-white' : 'min-h-12 flex-1 rounded-2xl border border-lux-line px-3 text-[13.5px] font-bold text-lux-muted line-through'}>{name}</button>
                                ))}
                              </div>
                            ) : null}
                            {space.accents.map((accent, i) => {
                              const patch = (p: Partial<typeof accent>) => updateSpace(space.id, { accents: space.accents.map((x, j) => (j === i ? { ...x, ...p } : x)) })
                              return (
                                <div key={i} className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-2xl border border-lux-line p-3">
                                  <SmallNumber label="डिज़ाइन चौड़ाई" value={accent.widthFt} onChange={(v) => patch({ widthFt: v })} step={0.5} />
                                  <SmallNumber label="डिज़ाइन ऊँचाई" value={accent.heightFt} onChange={(v) => patch({ heightFt: v })} step={0.5} />
                                  <button type="button" aria-label="डिज़ाइन हटाएं" onClick={() => updateSpace(space.id, { accents: space.accents.filter((_, j) => j !== i) })} className="inline-flex size-12 items-center justify-center rounded-full text-lux-rose"><Trash2 className="size-5" aria-hidden="true" /></button>
                                </div>
                              )
                            })}
                            <button type="button" onClick={() => updateSpace(space.id, { accents: [...space.accents, { label: '', widthFt: 4, heightFt: 7, productId: null }] })} className={`${secondaryBtn} mt-3`}><Plus className="size-4" aria-hidden="true" /> शावर / डिज़ाइन दीवार</button>
                            {comp && space.wallMode !== 'none' ? (
                              <p className="mt-2 text-[12.5px] font-semibold text-lux-muted">दीवार: {Math.round(comp.wallGrossSqft)} − दरवाज़े/खिड़की {Math.round(comp.wallDeductionSqft)} = {Math.round(comp.wallNetSqft)} वर्ग फुट</p>
                            ) : null}
                          </div>

                          {/* Deductions */}
                          {space.wallMode !== 'none' || space.skirting ? (
                            <div className="rounded-2xl bg-lux-card p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[14px] font-bold text-lux-ink">दरवाज़े और खिड़की (टाइल नहीं लगेगी)</p>
                                <button
                                  type="button"
                                  onClick={() => updateSpace(space.id, { deductions: [...space.deductions, { kind: 'door', widthFt: 3, heightFt: 7, count: 1 }] })}
                                  className="inline-flex min-h-10 items-center gap-1 rounded-full bg-lux-gold-soft px-3 text-[13px] font-bold text-lux-ink"
                                >
                                  <Plus className="size-4" aria-hidden="true" /> जोड़ें
                                </button>
                              </div>
                              {space.deductions.length === 0 ? (
                                <p className="mt-2 text-[12.5px] text-lux-muted">कोई दरवाज़ा/खिड़की नहीं जोड़ी।</p>
                              ) : (
                                <ul className="mt-2 flex flex-col gap-2">
                                  {space.deductions.map((d, i) => (
                                    <li key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                                      <label className="flex flex-col gap-1">
                                        <span className="text-[11.5px] font-bold text-lux-muted">क्या</span>
                                        <select className="h-11 rounded-xl border border-lux-line bg-lux-card px-2 text-[13.5px] font-bold text-lux-ink" value={d.kind} onChange={(e) => updateDeduction(space.id, i, { kind: e.target.value as SpaceDeduction['kind'] })}>
                                          <option value="door">दरवाज़ा</option>
                                          <option value="window">खिड़की</option>
                                          <option value="other">अन्य</option>
                                        </select>
                                      </label>
                                      <SmallNumber label="चौड़ाई (फुट)" value={d.widthFt} onChange={(v) => updateDeduction(space.id, i, { widthFt: v })} step={0.5} />
                                      <SmallNumber label="ऊँचाई (फुट)" value={d.heightFt} onChange={(v) => updateDeduction(space.id, i, { heightFt: v })} step={0.5} />
                                      <button type="button" onClick={() => updateSpace(space.id, { deductions: space.deductions.filter((_, j) => j !== i) })} aria-label="हटाएं" className="mb-0.5 inline-flex size-11 items-center justify-center rounded-full text-lux-rose hover:bg-lux-rose-soft">
                                        <Trash2 className="size-4" aria-hidden="true" />
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ) : null}

                          {/* Skirting */}
                          <div className="rounded-2xl bg-lux-card p-3">
                            <Toggle checked={space.skirting} onChange={(v) => updateSpace(space.id, { skirting: v })} label="स्कर्टिंग (दीवार के नीचे पट्टी)" />
                            {space.skirting ? (
                              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <SmallNumber label="स्कर्टिंग ऊँचाई (इंच)" value={space.skirtingHeightIn} onChange={(v) => updateSpace(space.id, { skirtingHeightIn: v })} />
                              </div>
                            ) : null}
                          </div>

                          {/* Kitchen */}
                          {space.type === 'kitchen' ? (
                            <div className="flex flex-col gap-3 rounded-2xl bg-lux-card p-3">
                              <div>
                                <Toggle checked={space.counter} onChange={(v) => updateSpace(space.id, { counter: v })} label="किचन प्लेटफॉर्म (ग्रेनाइट / मार्बल)" />
                                {space.counter ? (
                                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    <SmallNumber label="प्लेटफॉर्म लंबाई (फुट)" value={space.counterLengthFt} onChange={(v) => updateSpace(space.id, { counterLengthFt: v })} step={0.5} />
                                    <SmallNumber label="प्लेटफॉर्म चौड़ाई (फुट)" value={space.counterWidthFt} onChange={(v) => updateSpace(space.id, { counterWidthFt: v })} step={0.5} />
                                    <SmallNumber label="सिंक कटाई (वर्ग फुट)" value={space.sinkSqft} onChange={(v) => updateSpace(space.id, { sinkSqft: v })} step={0.5} />
                                  </div>
                                ) : null}
                              </div>
                              <div>
                                <Toggle checked={space.backsplash} onChange={(v) => updateSpace(space.id, { backsplash: v })} label="बैकस्प्लैश (चूल्हे के पीछे)" />
                                {space.backsplash ? (
                                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    <SmallNumber label="लंबाई (फुट)" value={space.backsplashLengthFt} onChange={(v) => updateSpace(space.id, { backsplashLengthFt: v })} step={0.5} />
                                    <SmallNumber label="ऊँचाई (फुट)" value={space.backsplashHeightFt} onChange={(v) => updateSpace(space.id, { backsplashHeightFt: v })} step={0.5} />
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          ) : null}

                          {/* Stairs */}
                          {space.type === 'staircase' && space.stairs ? (
                            <div className="rounded-2xl bg-lux-card p-3">
                              <p className="text-[14px] font-bold text-lux-ink">सीढ़ी की नाप</p>
                              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                <SmallNumber label="स्टेप (ट्रेड)" value={space.stairs.steps} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, steps: Math.round(v) } })} />
                                <SmallNumber label="राइजर" value={space.stairs.risers} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, risers: Math.round(v) } })} />
                                <SmallNumber label="चौड़ाई (फुट)" value={space.stairs.widthFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, widthFt: v } })} step={0.5} />
                                <SmallNumber label="ट्रेड गहराई (फुट)" value={space.stairs.treadDepthFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, treadDepthFt: v } })} step={0.05} />
                                <SmallNumber label="राइजर ऊँचाई (फुट)" value={space.stairs.riserHeightFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, riserHeightFt: v } })} step={0.01} />
                                <SmallNumber label="लैंडिंग गिनती" value={space.stairs.landingCount} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, landingCount: Math.round(v) } })} />
                                {space.stairs.landingCount > 0 ? (
                                  <>
                                    <SmallNumber label="लैंडिंग लंबाई (फुट)" value={space.stairs.landingLengthFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, landingLengthFt: v } })} />
                                    <SmallNumber label="लैंडिंग चौड़ाई (फुट)" value={space.stairs.landingWidthFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, landingWidthFt: v } })} />
                                  </>
                                ) : null}
                              </div>
                              <div className="mt-2">
                                <Toggle checked={space.stairs.cladding} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, cladding: v } })} label="साइड क्लैडिंग भी चाहिए" />
                                {space.stairs.cladding ? (
                                  <div className="mt-2 grid grid-cols-2 gap-3">
                                    <SmallNumber label="साइड लंबाई (फुट)" value={space.stairs.claddingLengthFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, claddingLengthFt: v } })} />
                                    <SmallNumber label="साइड ऊँचाई (फुट)" value={space.stairs.claddingHeightFt} onChange={(v) => updateSpace(space.id, { stairs: { ...space.stairs!, claddingHeightFt: v } })} />
                                  </div>
                                ) : null}
                              </div>
                              <p className="mt-2 text-[12px] text-lux-muted">ट्रेड और राइजर अलग-अलग गिने जाते हैं। {preset.en} · साइट पर नाप जांच लें।</p>
                            </div>
                          ) : null}
                          {comp && comp.notes.length > 0 ? (
                            <ul className="flex flex-col gap-1 text-[12.5px] font-semibold text-lux-amber">
                              {comp.notes.map((note) => (
                                <li key={note}>• {note}</li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>
        </div>

        {step === 3 ? (
          <SectionCard title="टाइल या मार्बल चुनें" subtitle="हर जगह के लिए सामान चुनें — मात्रा और रुपये अपने आप बनेंगे">
            {spaces.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-lux-line px-4 py-8 text-center text-[15px] text-lux-muted">पहले कमरे जोड़ें</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {spaces.map((space) => {
                  const stairs = space.type === 'staircase' ? space.stairs : null
                  return (
                    <li key={space.id} className="flex flex-col gap-3 rounded-[24px] border border-lux-line bg-lux-card p-3">
                      <div className="flex items-center gap-3">
                        <RoomThumb type={space.type} className="size-14 shrink-0 rounded-2xl" />
                        <div className="min-w-0">
                          <p className="truncate text-[16px] font-extrabold text-lux-ink">{space.name}</p>
                          <p className="text-[12.5px] font-semibold text-lux-muted">{floorName(space.floorNo)} · {space.lengthFt} × {space.widthFt} फुट</p>
                        </div>
                      </div>
                      {stairs ? (
                        <ProductSelect products={catalog} label="सीढ़ी का प्रोडक्ट (मार्बल / ग्रेनाइट)" value={stairs.productId} onChange={(v) => updateSpace(space.id, { stairs: { ...stairs, productId: v } })} />
                      ) : null}
                      {space.floor ? (
                        <ProductSelect products={catalog} label="फर्श का प्रोडक्ट" value={space.floorProductId} onChange={(v) => updateSpace(space.id, { floorProductId: v })} />
                      ) : null}
                      {space.wallMode !== 'none' ? (
                        <ProductSelect products={catalog} label="दीवार का प्रोडक्ट" value={space.wallProductId} onChange={(v) => updateSpace(space.id, { wallProductId: v })} />
                      ) : null}
                      {space.accents.map((accent, i) => (
                        <ProductSelect
                          key={i}
                          products={catalog}
                          label={`डिज़ाइन टाइल ${i + 1} (${accent.widthFt} × ${accent.heightFt} फुट)`}
                          value={accent.productId}
                          onChange={(v) => updateSpace(space.id, { accents: space.accents.map((x, j) => (j === i ? { ...x, productId: v } : x)) })}
                        />
                      ))}
                      {space.skirting ? (
                        <ProductSelect products={catalog} label="स्कर्टिंग का प्रोडक्ट" value={space.skirtingProductId} onChange={(v) => updateSpace(space.id, { skirtingProductId: v })} />
                      ) : null}
                      {space.type === 'kitchen' && space.counter ? (
                        <ProductSelect products={catalog} label="प्लेटफॉर्म प्रोडक्ट" value={space.counterProductId} onChange={(v) => updateSpace(space.id, { counterProductId: v })} />
                      ) : null}
                      {space.type === 'kitchen' && space.backsplash ? (
                        <ProductSelect products={catalog} label="बैकस्प्लैश प्रोडक्ट" value={space.backsplashProductId} onChange={(v) => updateSpace(space.id, { backsplashProductId: v })} />
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>
        ) : null}

        {/* Report + customer + save */}
        <div className={cn('flex min-w-0 flex-col gap-5', step < 4 && 'hidden')}>
          <section id="estimate-report" className={cn('flex scroll-mt-24 flex-col gap-4 rounded-[28px] bg-lux-ink p-5 text-white shadow-[0_22px_50px_-30px_rgba(24,24,27,0.9)]', step !== 4 && 'hidden')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-lux-gold-bright">अनुमानित हिसाब</p>
                <p className="mt-1 text-[13px] text-white/60">{spaces.length} जगह · बर्बादी {effectiveConfig.wastagePct}%</p>
              </div>
              <p className="text-right">
                <span className="block text-[12px] font-bold text-white/60">कुल अनुमान</span>
                <span className="block text-[30px] font-extrabold leading-none tabular-nums tracking-tight">{formatINR(result.totals.totalCostPaise / 100)}</span>
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-white/8 px-3 py-2.5">
                <dt className="text-[11.5px] font-bold text-white/60">फर्श</dt>
                <dd className="text-[19px] font-extrabold tabular-nums">{Math.round(result.totals.floorAreaSqft)} <span className="text-[11px] font-bold text-white/60">वर्ग फुट</span></dd>
              </div>
              <div className="rounded-2xl bg-white/8 px-3 py-2.5">
                <dt className="text-[11.5px] font-bold text-white/60">दीवार</dt>
                <dd className="text-[19px] font-extrabold tabular-nums">{Math.round(result.totals.wallAreaSqft)} <span className="text-[11px] font-bold text-white/60">वर्ग फुट</span></dd>
              </div>
              <div className="rounded-2xl bg-white/8 px-3 py-2.5">
                <dt className="text-[11.5px] font-bold text-white/60">स्कर्टिंग</dt>
                <dd className="text-[19px] font-extrabold tabular-nums">{Math.round(result.totals.skirtingRft)} <span className="text-[11px] font-bold text-white/60">र.फुट</span></dd>
              </div>
            </dl>
            {!hasProducts ? <p className="rounded-2xl bg-white/10 px-4 py-3 text-[13px] font-semibold text-white/85">दुकान में अभी भाव वाले प्रोडक्ट नहीं हैं — पहले सामान जोड़ें, तभी रुपये का हिसाब बनेगा। क्षेत्रफल का हिसाब तैयार है।</p> : null}
          </section>

          {options.length > 0 ? (
            <SectionCard title="तीन दाम, आप चुनें" className={cn(step !== 4 && 'hidden')}>
              <div className="grid grid-cols-3 gap-2">
                {options.map((option) => {
                  const cover = catalog.find((p) => p.id === option.result.materials[0]?.productId && (p.variantId ?? null) === option.result.materials[0]?.variantId)
                  return (
                    <button key={option.tier} type="button" onClick={() => { setSpaces(option.spaces); say(`${TIER_LABEL[option.tier]} सामान लगाया। कुल ${Math.round(option.result.totals.totalCostPaise / 100)} रुपये`) }} className="overflow-hidden rounded-[22px] border-2 border-lux-line bg-lux-card text-left hover:border-lux-gold">
                      <ProductPhoto product={cover} className="aspect-square w-full rounded-none" />
                      <span className="block p-2.5">
                        <span className="block text-[15px] font-extrabold text-lux-ink">{TIER_LABEL[option.tier]}</span>
                        <span className="block text-[16px] font-extrabold tabular-nums text-lux-gold">{formatINR(Math.round(option.result.totals.totalCostPaise / 100))}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              {options.length < 3 ? <p className="mt-3 text-[13px] font-semibold text-lux-muted">दुकान में भाव वाले कम सामान हैं, इसलिए {options.length} ही विकल्प बने।</p> : null}
            </SectionCard>
          ) : null}

          <SectionCard title="सामान की सूची" subtitle="प्रोडक्ट चुनने पर मात्रा, बॉक्स और रुपये अपने आप बनते हैं" className={cn(step !== 4 && 'hidden')}>
            {result.materials.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी किसी जगह में प्रोडक्ट नहीं चुना गया।</p>
            ) : (
              <ul className="flex flex-col divide-y divide-lux-line">
                {result.materials.map((m) => (
                  <li key={`${m.productId}:${m.variantId ?? ''}`} className="flex items-start gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-extrabold leading-snug text-lux-ink">{m.productName}</span>
                      <span className="mt-0.5 block text-[12.5px] font-semibold text-lux-muted">
                        {m.pricingQty} {UNIT_LABELS[m.pricingUnit].hi}
                        {m.boxes != null ? ` · ${m.boxes} बॉक्स` : ''}
                        {m.pieces != null && m.boxes == null ? ` · ${m.pieces} नग` : m.pieces != null ? ` · ${m.pieces} नग` : ''}
                        {m.coverageSqft != null ? ` · ${Math.round(m.coverageSqft)} वर्ग फुट` : ''}
                        {m.remainingSqft ? ` · बचेगा ≈ ${Math.round(m.remainingSqft)} वर्ग फुट` : ''}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-lux-muted">{m.surfaces.length} जगह · ₹{m.rate}/{UNIT_LABELS[m.pricingUnit].short}</span>
                    </span>
                    <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-lux-ink">{formatINR(m.amountPaise / 100)}</span>
                  </li>
                ))}
              </ul>
            )}

            {result.extras.length > 0 ? (
              <div className="mt-3 rounded-2xl bg-lux-gold-soft/60 p-3">
                <p className="text-[14px] font-extrabold text-lux-ink">एडहेसिव और ग्राउट</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {result.extras.map((extra) => (
                    <li key={extra.key} className="flex items-start justify-between gap-3 text-[13.5px]">
                      <span className="min-w-0">
                        <span className="block font-bold text-lux-ink">{extra.label}: {extra.quantity} {extra.unit}</span>
                        <span className="block text-[12px] text-lux-muted">{extra.note}</span>
                      </span>
                      {extra.amountPaise > 0 ? <span className="shrink-0 font-extrabold tabular-nums text-lux-ink">{formatINR(extra.amountPaise / 100)}</span> : <span className="shrink-0 text-[12px] font-semibold text-lux-muted">भाव सेटिंग में</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.unassigned.length > 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-lux-amber/50 bg-lux-amber-soft/50 p-3">
                <p className="text-[13.5px] font-extrabold text-lux-amber">इन जगहों में प्रोडक्ट नहीं चुना</p>
                <ul className="mt-1 flex flex-col gap-1 text-[12.5px] font-semibold text-lux-ink/80">
                  {result.unassigned.slice(0, 10).map((u, i) => (
                    <li key={`${u.label}-${i}`}>• {u.label} — {u.runningFt != null ? `${Math.round(u.runningFt)} रनिंग फुट` : `${Math.round(u.areaSqft)} वर्ग फुट`}{u.surface === 'skirting' ? ' (स्कर्टिंग)' : ''}</li>
                  ))}
                  {result.unassigned.length > 10 ? <li>… और {result.unassigned.length - 10}</li> : null}
                </ul>
              </div>
            ) : null}

            {result.warnings.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-1 text-[12.5px] font-semibold text-lux-amber">
                {result.warnings.map((w) => (
                  <li key={w}>• {w}</li>
                ))}
              </ul>
            ) : null}
          </SectionCard>

          <SectionCard title="गणना की सेटिंग" className={cn(step !== 4 && 'hidden')} action={<button type="button" onClick={() => setShowSettings((v) => !v)} className="min-h-10 rounded-full px-3 text-[13px] font-bold text-lux-violet hover:bg-lux-violet-soft">{showSettings ? 'छिपाएं' : 'दिखाएं'}</button>}>
            {showSettings ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="एक बैग से वर्ग फुट" hint="20 किलो बैग, 3 मिमी बेड">
                  <input className={inputCls} inputMode="decimal" value={adhesiveCoverage} onChange={(e) => setAdhesiveCoverage(e.target.value)} />
                </Field>
                <Field label="टाइल के बीच जोड़ (मिमी)">
                  <input className={inputCls} inputMode="decimal" value={groutJointMm} onChange={(e) => setGroutJointMm(e.target.value)} />
                </Field>
                <div className="col-span-2"><ProductSelect products={catalog.filter((p) => p.variantId == null)} label="एडहेसिव" value={adhesiveProductId || null} onChange={(v) => setAdhesiveProductId(v ?? '')} /></div>
                <div className="col-span-2"><ProductSelect products={catalog.filter((p) => p.variantId == null)} label="ग्राउट" value={groutProductId || null} onChange={(v) => setGroutProductId(v ?? '')} /></div>
                <p className="col-span-2 text-[12px] text-lux-muted">यहाँ बदला हुआ हिसाब इसी बार लगेगा और सेव करते समय प्रोजेक्ट में भी रहेगा।</p>
              </div>
            ) : (
              <p className="text-[13px] text-lux-muted">बर्बादी {effectiveConfig.wastagePct}% · एडहेसिव 1 बैग ≈ {effectiveConfig.adhesiveBagCoverageSqft} वर्ग फुट · जोड़ {effectiveConfig.groutJointMm} मिमी</p>
            )}
          </SectionCard>

          <SectionCard title="ग्राहक और सेव" className={cn(step !== 5 && 'hidden')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="प्रोजेक्ट का नाम" className="sm:col-span-2">
                <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="जैसे: रमेश का नया मकान" />
              </Field>
              <Field label="ग्राहक चुनें">
                <select className={selectCls} value={customerId} onChange={(e) => selectCustomer(e.target.value)}>
                  <option value="">— नया / बिना —</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.mobile ? ` · ${c.mobile}` : ''}</option>
                  ))}
                </select>
              </Field>
              <Field label="ग्राहक का नाम">
                <input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="नाम" />
              </Field>
              <Field label="मोबाइल">
                <input className={inputCls} inputMode="numeric" value={customerMobile} onChange={(e) => setCustomerMobile(e.target.value)} placeholder="10 अंक" />
              </Field>
              <Field label="जगह / पता">
                <input className={inputCls} value={siteLocation} onChange={(e) => setSiteLocation(e.target.value)} placeholder="मोहल्ला, नगर" />
              </Field>
            </div>

            {error ? <p role="alert" className="mt-3 rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
            {notice ? <p role="status" className="mt-3 rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{notice}</p> : null}

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => save('quotation')} disabled={saving !== null || converting} className={primaryBtn + ' flex-1'}>
                {saving === 'quotation' ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Save className="size-5" aria-hidden="true" />}
                {saving === 'quotation' ? 'सेव हो रहा है…' : 'कोटेशन सेव करें'}
              </button>
              <button type="button" onClick={() => save('draft')} disabled={saving !== null} className={secondaryBtn + ' flex-1'}>
                {saving === 'draft' ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : null}
                ड्राफ्ट सेव
              </button>
            </div>

            {projectId ? (
              <Link href={`/admin/estimator/${projectId}/quotation`} className={`${goldBtn} mt-3 w-full`}><FileText className="size-5" aria-hidden="true" /> कोटेशन देखें / प्रिंट / भेजें</Link>
            ) : null}

            <div className="mt-4 rounded-2xl bg-lux-gold-soft/60 p-4">
              <p className="flex items-center gap-2 text-[15px] font-extrabold text-lux-ink"><House className="size-5 text-lux-gold" aria-hidden="true" /> कोटेशन मंज़ूर हुआ? बिल बनाइए</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-lux-muted">बिल बनने पर ही स्टॉक घटेगा — कोटेशन या ड्राफ्ट से स्टॉक नहीं घटता।</p>
              {convertedInvoiceId ? (
                <a href={`/admin/bills/${convertedInvoiceId}`} className={goldBtn + ' mt-3 w-full'}>बिल खोलें</a>
              ) : (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Field label="अभी जमा (₹)">
                      <input className={inputCls} inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} placeholder="0" />
                    </Field>
                    <Field label="तरीका">
                      <select className={selectCls} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                        {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                          <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <button type="button" onClick={convert} disabled={converting || saving !== null || result.totals.totalCostPaise <= 0} className={goldBtn + ' mt-3 w-full'}>
                    {converting ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Save className="size-5" aria-hidden="true" />}
                    {converting ? 'बिल बन रहा है…' : 'कोटेशन से बिल बनाओ'}
                  </button>
                </>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
      <div className="flex gap-3">
        {step > 0 ? (
          <button type="button" onClick={() => { setStep(step - 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={secondaryBtn + ' min-h-14 flex-1'}>
            <ArrowLeft className="size-5" aria-hidden="true" /> पीछे
          </button>
        ) : null}
        {step < ESTIMATOR_STEPS.length - 1 ? (
          <button type="button" onClick={() => { setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={primaryBtn + ' flex-[2]'}>
            आगे: {ESTIMATOR_STEPS[step + 1]} <ArrowRight className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <GuidedQuestions open={guideOpen} spaces={spaces} onApply={(id, change) => setSpaces((prev) => prev.map((s) => (s.id === id ? change(s) : s)))} onClose={() => setGuideOpen(false)} />
    </div>
  )
}

