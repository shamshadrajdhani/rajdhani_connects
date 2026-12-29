'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, Loader2, X } from 'lucide-react'
import { adjustStockAction, askShopAction, recordPaymentAction } from '@/app/admin/(panel)/retail-actions'
import { sellableKey } from '@/lib/retail/estimate'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, UNIT_LABELS, type CustomerRecord, type RetailProduct } from '@/lib/retail/types'
import { parseShopCommand, type ShopCommand } from '@/lib/voice/commands'
import { speakHindi } from '@/lib/voice/use-speech'
import { ProductPhoto } from './product-photo-picker'
import { VoiceButton } from './voice-button'

type Change = Extract<ShopCommand, { type: 'stock_change' | 'record_payment' }>

/** The shop's microphone: opens screens, answers questions, and changes stock or money only after ✓. */
export function ShopVoice({ products, customers, examples, hero = false }: { products: RetailProduct[]; customers: Pick<CustomerRecord, 'id' | 'name' | 'mobile'>[]; examples: string[]; hero?: boolean }) {
  const router = useRouter()
  const [heard, setHeard] = useState('')
  const [answer, setAnswer] = useState('')
  const [link, setLink] = useState<string | null>(null)
  const [choices, setChoices] = useState<RetailProduct[]>([])
  const [change, setChange] = useState<Change | null>(null)
  const [busy, setBusy] = useState(false)
  const key = useRef('')
  const context = useMemo(() => ({ products, customers }), [products, customers])

  const say = (text: string) => {
    setAnswer(text)
    speakHindi(text)
  }
  const speakPrice = (product: RetailProduct) => {
    const unit = UNIT_LABELS[product.pricingUnit].hi
    say(`${product.hindiName || product.name} का भाव ${product.sellingPrice} रुपये प्रति ${unit} है। स्टॉक ${product.stockQty} ${unit} है।`)
    setLink(`/admin/products/item/${product.id}`)
  }
  const ask = (payload: unknown) => {
    setBusy(true)
    void askShopAction(payload)
      .then((r) => {
        say(r.ok ? r.say : r.error)
        setLink(r.ok ? r.href : null)
      })
      .catch(() => say('इंटरनेट नहीं है, फिर कोशिश करें'))
      .finally(() => setBusy(false))
  }

  function handle(transcript: string) {
    setHeard(transcript)
    setAnswer('')
    setLink(null)
    setChoices([])
    setChange(null)
    const command = parseShopCommand(transcript, context)
    switch (command.type) {
      case 'navigate':
        say(command.say)
        return router.push(command.href)
      case 'price': {
        const product = products.find((p) => p.id === command.productId && (p.variantId ?? null) === command.variantId)
        return product ? speakPrice(product) : undefined
      }
      case 'choose_product':
        setChoices(products.filter((p) => command.productIds.includes(sellableKey(p))))
        return say(command.say)
      case 'outstanding':
        return ask({ customerId: command.customerId })
      case 'report':
        return ask({ question: command.question, period: command.period })
      case 'stock_change':
      case 'record_payment':
        key.current = crypto.randomUUID()
        setChange(command)
        return say(command.say)
      default:
        return say(command.say)
    }
  }

  function confirm() {
    if (!change) return
    setBusy(true)
    const done = change.type === 'stock_change'
      ? adjustStockAction({ productId: change.productId, variantId: change.variantId, quantity: change.quantity, unit: change.unit, mode: change.mode, note: 'आवाज़ से', idempotencyKey: key.current })
      : recordPaymentAction({ customerId: change.customerId, invoiceId: null, amount: change.amount, method: change.method, note: 'आवाज़ से', idempotencyKey: key.current })
    void done
      .then((r) => {
        if (!r.ok) return say(r.error)
        setChange(null)
        say(change.type === 'stock_change' ? `हो गया। अब स्टॉक ${r.newStock}` : `${Number(r.appliedPaise) / 100} रुपये जमा हो गए`)
        router.refresh()
      })
      .catch(() => say('इंटरनेट नहीं है। हरा बटन फिर दबाएं, दो बार नहीं चढ़ेगा'))
      .finally(() => setBusy(false))
  }

  const changeProduct = change?.type === 'stock_change' ? products.find((p) => p.id === change.productId && (p.variantId ?? null) === change.variantId) : null

  return (
    <section id="voice" aria-label="आवाज़ से काम" className={hero ? 'flex flex-col gap-1' : 'scroll-mt-24 rounded-[28px] border border-lux-line bg-lux-card p-3 sm:p-4'}>
      {hero ? (
        <div className="rounded-[28px] border border-lux-line bg-lux-card px-4 py-8">
          <VoiceButton hero primary onTranscript={handle} label="दबाकर बोलिए" hint={`जैसे: “${examples[0]}”`} />
        </div>
      ) : (
        <VoiceButton primary onTranscript={handle} label="दबाकर बोलिए" hint={examples[0]} />
      )}
      {hero ? <h2 className="mt-4 px-1 text-[15px] font-extrabold text-lux-ink">ऐसे बोल सकते हैं</h2> : null}
      <div className={hero ? 'mt-2 flex flex-wrap gap-2' : 'no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-0.5'} role="group" aria-label="उदाहरण">
        {examples.map((example) => (
          <button key={example} type="button" onClick={() => handle(example)} className="min-h-12 shrink-0 whitespace-nowrap rounded-full border border-lux-line bg-lux-canvas px-4 text-[14px] font-semibold text-lux-ink hover:bg-lux-gold-soft">{example}</button>
        ))}
      </div>
      {heard || answer ? (
        <div aria-live="polite" className={hero ? 'mt-3 rounded-[24px] border border-lux-line bg-lux-card px-5 py-4' : 'mt-3 rounded-2xl bg-lux-canvas px-4 py-3'}>
          {hero ? <p className="text-[12.5px] font-bold text-lux-muted">आपने कहा</p> : null}
          <p className={hero ? 'text-[18px] font-bold text-lux-ink' : 'text-[13.5px] text-lux-muted'}>{hero ? heard : `आपने कहा: ${heard}`}</p>
          {hero && answer ? <p className="mt-3 border-t border-lux-line pt-3 text-[12.5px] font-bold text-lux-muted">जवाब</p> : null}
          {answer ? <p className={hero ? 'text-[19px] font-extrabold leading-snug text-lux-violet-strong' : 'mt-1 text-[17px] font-bold leading-snug text-lux-ink'}>{answer}</p> : null}
          {link ? <Link href={link} className="mt-2 inline-flex min-h-12 items-center gap-2 font-bold text-lux-violet">पूरा देखें <ArrowRight className="size-5" aria-hidden="true" /></Link> : null}
        </div>
      ) : null}
      {change ? (
        <div role="group" aria-label="पक्का करें" className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-lux-gold p-3">
          {change.type === 'stock_change' ? <ProductPhoto product={changeProduct} /> : null}
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold text-lux-ink">{change.type === 'stock_change' ? changeProduct?.hindiName || changeProduct?.name : customers.find((c) => c.id === change.customerId)?.name}</span>
            <span className={`block text-[24px] font-extrabold tabular-nums ${change.type === 'stock_change' && change.mode === 'remove' ? 'text-lux-rose' : 'text-lux-green'}`}>
              {change.type === 'stock_change' ? `${change.mode === 'remove' ? '−' : '+'}${change.quantity} ${UNIT_LABELS[change.unit].hi}` : `${formatINR(change.amount)} ${PAYMENT_METHOD_LABELS[change.method]}`}
            </span>
          </span>
          <button type="button" onClick={() => setChange(null)} disabled={busy} aria-label="नहीं" className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-lux-rose-soft text-lux-rose"><X className="size-7" aria-hidden="true" /></button>
          <button type="button" onClick={confirm} disabled={busy} aria-label="सही है" className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-lux-green text-white">{busy ? <Loader2 className="size-7 animate-spin" aria-hidden="true" /> : <Check className="size-8" aria-hidden="true" />}</button>
        </div>
      ) : null}
      {choices.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="सही सामान चुनें">
          {choices.map((product) => (
            <button key={sellableKey(product)} type="button" onClick={() => { setChoices([]); speakPrice(product) }} className="overflow-hidden rounded-2xl border border-lux-line text-left hover:border-lux-gold">
              <ProductPhoto product={product} className="aspect-[4/3] w-full rounded-none" />
              <span className="block p-2 text-[14.5px] font-bold leading-snug text-lux-ink">{product.hindiName || product.name}</span>
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-2 px-2 text-[12px] leading-relaxed text-lux-muted">
        आपकी आवाज़ फोन या ब्राउज़र की कंपनी के पास जा सकती है। <Link href="/admin/settings#voice" className="font-bold text-lux-violet underline">सिर्फ फोन में रखें</Link>
      </p>
    </section>
  )
}
