'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BarChart3, Calculator, Gift, HardHat, House, Package, ScrollText, Users, Wallet, Warehouse,
  type LucideIcon,
} from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import { sellableKey } from '@/lib/retail/estimate'
import { UNIT_LABELS, type CustomerRecord, type RetailProduct } from '@/lib/retail/types'
import { parseShopCommand } from '@/lib/voice/commands'
import { speakHindi } from '@/lib/voice/use-speech'
import { VoiceButton } from './voice-button'

interface Tile {
  href: string
  hi: string
  en: string
  icon: LucideIcon
  primary?: boolean
}

const TILES: Tile[] = [
  { href: '/admin/billing', hi: 'नया बिल', en: 'Create bill', icon: Calculator, primary: true },
  { href: '/admin/products', hi: 'सामान', en: 'Products', icon: Package },
  { href: '/admin/estimator', hi: 'मकान का हिसाब', en: 'House estimator', icon: House },
  { href: '/admin/bills', hi: 'पुराने बिल', en: 'Bills', icon: ScrollText },
  { href: '/admin/inventory', hi: 'स्टॉक', en: 'Inventory', icon: Warehouse },
  { href: '/admin/contractors', hi: 'ठेकेदार', en: 'Contractors', icon: HardHat },
  { href: '/admin/rewards-engine', hi: 'इनाम', en: 'Rewards', icon: Gift },
  { href: '/admin/customers', hi: 'ग्राहक', en: 'Customers', icon: Users },
  { href: '/admin/accounts', hi: 'पैसे का हिसाब', en: 'Accounts', icon: Wallet },
  { href: '/admin/reports', hi: 'रिपोर्ट', en: 'Reports', icon: BarChart3 },
]

const EXAMPLES = ['नया बिल बनाओ', 'आज की बिक्री दिखाओ', 'टाइल्स का स्टॉक दिखाओ', 'मकान का हिसाब लगाओ', 'व्हाइट मार्बल का भाव बताओ']

export function ShopHome({
  adminName,
  summary,
  products,
  customers,
  recentBills,
}: {
  adminName: string
  summary: {
    todaySales: number
    todayReceived: number
    outstanding: number
    todayInvoiceCount: number
    lowStockCount: number
    outOfStockCount: number
    pendingRewards: number
  }
  products: RetailProduct[]
  customers: Pick<CustomerRecord, 'id' | 'name' | 'mobile'>[]
  recentBills: { id: number; invoiceNumber: string; customerName: string | null; totalAmount: number; paymentStatus: string }[]
}) {
  const router = useRouter()
  const [heard, setHeard] = useState('')
  const [answer, setAnswer] = useState('')
  const [choices, setChoices] = useState<RetailProduct[]>([])

  const context = useMemo(() => ({ products, customers }), [products, customers])

  const speakPrice = useCallback((product: RetailProduct) => {
    const price = Number.isInteger(product.sellingPrice) ? String(product.sellingPrice) : product.sellingPrice.toFixed(2)
    const line = `${product.hindiName || product.name} का भाव ${price} रुपये प्रति ${UNIT_LABELS[product.pricingUnit].hi} है। स्टॉक ${product.stockQty} है।`
    setAnswer(line)
    speakHindi(line)
  }, [])

  const handleTranscript = useCallback(
    (transcript: string) => {
      setHeard(transcript)
      setChoices([])
      const command = parseShopCommand(transcript, context)
      if (command.type === 'navigate') {
        speakHindi(command.say)
        setAnswer(command.say)
        router.push(command.href)
        return
      }
      if (command.type === 'price') {
        const key = command.variantId ? `${command.productId}:${command.variantId}` : String(command.productId)
        const product = products.find((p) => sellableKey(p) === key)
        if (product) speakPrice(product)
        return
      }
      if (command.type === 'choose_product') {
        const picked = products.filter((p) => command.productIds.includes(sellableKey(p)))
        setChoices(picked)
        setAnswer(command.say)
        speakHindi(command.say)
        return
      }
      if (command.type === 'outstanding') {
        speakHindi(command.say)
        setAnswer(command.say)
        router.push(`/admin/customers/${command.customerId}`)
        return
      }
      setAnswer(command.say)
      speakHindi(command.say)
    },
    [context, products, router, speakPrice],
  )

  const firstName = adminName.split(' ')[0] || adminName

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-1">
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">राजधानी कनेक्ट्स · दुकान</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink sm:text-4xl">नमस्ते, {firstName}</h1>
      </header>

      <section aria-label="आज का हिसाब" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label="आज की बिक्री" value={formatINR(summary.todaySales)} sub={`${summary.todayInvoiceCount} बिल`} tone="ink" />
        <SummaryCard label="आज जमा हुए पैसे" value={formatINR(summary.todayReceived)} sub="नकद + ऑनलाइन" tone="green" />
        <SummaryCard label="बाजार में बाकी" value={formatINR(summary.outstanding)} sub="ग्राहकों से लेना है" tone="amber" href="/admin/accounts" />
        <SummaryCard
          label="स्टॉक की चिंता"
          value={
            summary.outOfStockCount + summary.lowStockCount > 0
              ? `${summary.outOfStockCount + summary.lowStockCount} सामान`
              : 'सब ठीक'
          }
          sub={summary.outOfStockCount > 0 ? `${summary.outOfStockCount} खत्म, ${summary.lowStockCount} कम` : `${summary.lowStockCount} कम`}
          tone="rose"
          href="/admin/inventory?filter=low"
        />
      </section>

      <section aria-label="आवाज़ से काम" className="rounded-[28px] border border-lux-line bg-lux-card p-3 shadow-[0_1px_2px_rgba(24,24,27,0.04),0_14px_34px_-26px_rgba(24,24,27,0.35)] sm:p-4">
        <VoiceButton onTranscript={handleTranscript} label="दबाकर बोलिए — क्या करना है?" hint="जैसे: नया बिल बनाओ, आज की बिक्री दिखाओ" />
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-0.5" aria-label="उदाहरण">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleTranscript(example)}
              className="min-h-10 shrink-0 whitespace-nowrap rounded-full border border-lux-line bg-lux-canvas px-4 text-[13px] font-semibold text-lux-ink/80 transition-colors hover:border-lux-gold/50 hover:bg-lux-gold-soft"
            >
              {example}
            </button>
          ))}
        </div>
        {heard || answer ? (
          <div aria-live="polite" className="mt-3 flex flex-col gap-1 rounded-2xl bg-lux-canvas px-4 py-3 text-[14px]">
            {heard ? <p className="text-lux-muted"><span className="font-bold text-lux-ink">आपने कहा:</span> {heard}</p> : null}
            {answer && answer !== heard ? <p className="font-semibold text-lux-ink">{answer}</p> : null}
          </div>
        ) : null}
        {choices.length > 0 ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="सही सामान चुनें">
            {choices.map((product) => (
              <button
                key={sellableKey(product)}
                type="button"
                onClick={() => {
                  setChoices([])
                  speakPrice(product)
                }}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-lux-line bg-lux-card p-2 text-left transition-colors hover:border-lux-gold"
              >
                <ProductThumb src={product.imageUrl || product.categoryImage} alt="" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] font-bold leading-snug text-lux-ink">{product.hindiName || product.name}</span>
                  <span className="block text-[12.5px] text-lux-muted">{formatINR(product.sellingPrice)}</span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <p className="mt-2 px-2 text-[11.5px] leading-relaxed text-lux-muted">
          आवाज़ पहचानने के लिए फ़ोन या ब्राउज़र की स्पीच सेवा इस्तेमाल हो सकती है। रिकॉर्डिंग सेव नहीं होती, माइक सिर्फ़ एक बार सुनता है।
        </p>
      </section>

      <section aria-label="मुख्य काम" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {TILES.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className={
              tile.primary
                ? 'group flex min-h-[124px] flex-col justify-between rounded-[26px] bg-lux-ink p-4 text-white shadow-[0_18px_40px_-24px_rgba(24,24,27,0.9)] transition-transform hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet active:scale-[0.98]'
                : 'group flex min-h-[124px] flex-col justify-between rounded-[26px] border border-lux-line bg-lux-card p-4 text-lux-ink transition-all hover:-translate-y-0.5 hover:border-lux-gold/60 hover:shadow-[0_14px_30px_-20px_rgba(24,24,27,0.4)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet active:scale-[0.98]'
            }
          >
            <span
              className={
                tile.primary
                  ? 'flex size-12 items-center justify-center rounded-2xl bg-lux-gold-bright text-lux-ink'
                  : 'flex size-12 items-center justify-center rounded-2xl bg-lux-gold-soft text-lux-gold transition-colors group-hover:bg-lux-gold-bright group-hover:text-lux-ink'
              }
              aria-hidden="true"
            >
              <tile.icon className="size-6" />
            </span>
            <span>
              <span className="block text-balance text-[19px] font-extrabold leading-tight">{tile.hi}</span>
              <span className={tile.primary ? 'block text-[12px] font-semibold text-white/60' : 'block text-[12px] font-semibold text-lux-muted'}>{tile.en}</span>
            </span>
          </Link>
        ))}
      </section>

      {summary.pendingRewards > 0 ? (
        <Link href="/admin/rewards-engine" className="flex items-center gap-3 rounded-3xl bg-lux-amber-soft px-5 py-4 text-[15px] font-bold text-lux-ink">
          <Gift className="size-6 shrink-0 text-lux-amber" aria-hidden="true" />
          <span className="flex-1">इनाम में {summary.pendingRewards} काम आपका इंतज़ार कर रहे हैं</span>
          <span className="text-[13px] font-bold text-lux-amber">देखें →</span>
        </Link>
      ) : null}

      <section aria-labelledby="recent-bills-heading" className="rounded-[28px] border border-lux-line bg-lux-card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="recent-bills-heading" className="text-[17px] font-bold text-lux-ink">पिछले बिल</h2>
          <Link href="/admin/bills" className="inline-flex min-h-10 items-center rounded-full px-3 text-[14px] font-bold text-lux-violet hover:bg-lux-violet-soft">सभी बिल →</Link>
        </div>
        {recentBills.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-lux-line px-5 py-6 text-center text-[14px] text-lux-muted">अभी कोई बिल नहीं बना। नीचे “नया बिल” दबाइए।</p>
        ) : (
          <ul className="flex flex-col divide-y divide-lux-line">
            {recentBills.map((bill) => (
              <li key={bill.id}>
                <Link href={`/admin/bills/${bill.id}`} className="flex min-h-14 items-center gap-3 rounded-2xl px-1 transition-colors hover:bg-lux-gold-soft/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-lux-ink">{bill.customerName || 'सामान्य ग्राहक'}</span>
                    <span className="block text-[12.5px] text-lux-muted">{bill.invoiceNumber}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[15px] font-extrabold tabular-nums text-lux-ink">{formatINR(bill.totalAmount)}</span>
                    <span className={bill.paymentStatus === 'paid' ? 'text-[12px] font-bold text-lux-green' : bill.paymentStatus === 'partial' ? 'text-[12px] font-bold text-lux-amber' : 'text-[12px] font-bold text-lux-rose'}>
                      {bill.paymentStatus === 'paid' ? 'पूरा जमा' : bill.paymentStatus === 'partial' ? 'कुछ बाकी' : 'उधार'}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function SummaryCard({ label, value, sub, tone, href }: { label: string; value: string; sub: string; tone: 'ink' | 'green' | 'amber' | 'rose'; href?: string }) {
  const toneClass = {
    ink: 'bg-lux-ink text-white',
    green: 'bg-lux-green-soft text-lux-green',
    amber: 'bg-lux-amber-soft text-lux-amber',
    rose: 'bg-lux-rose-soft text-lux-rose',
  }[tone]
  const body = (
    <>
      <p className="text-[13px] font-bold leading-snug text-lux-muted">{label}</p>
      <p className={tone === 'ink' ? 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-[28px]' : tone === 'green' ? 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-green sm:text-[28px]' : tone === 'amber' ? 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-amber sm:text-[28px]' : 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-rose sm:text-[28px]'}>{value}</p>
      <p className="mt-1 text-[12px] text-lux-muted">{sub}</p>
    </>
  )
  const shell = tone === 'ink' ? 'rounded-[26px] bg-lux-ink p-4' : 'rounded-[26px] border border-lux-line bg-lux-card p-4'
  return href ? (
    <Link href={href} className={`${shell} transition-transform hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet`}>
      {body}
    </Link>
  ) : (
    <div className={shell}>{body}</div>
  )
}

function ProductThumb({ src, alt }: { src?: string | null; alt: string }) {
  if (!src) {
    return (
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-lux-canvas text-lux-muted" aria-hidden="true">
        <Package className="size-5" />
      </span>
    )
  }
  return <img src={src} alt={alt} className="size-12 shrink-0 rounded-xl border border-lux-line object-cover" loading="lazy" />
}
