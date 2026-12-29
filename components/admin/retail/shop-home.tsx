'use client'

import Link from 'next/link'
import {
  BarChart3, Calculator, Gift, HardHat, House, Package, ScrollText, Users, Wallet, Warehouse,
  type LucideIcon,
} from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import { type CustomerRecord, type RetailProduct } from '@/lib/retail/types'
import { ShopVoice } from './shop-voice'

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

const EXAMPLES = ['नया बिल बनाओ', 'आज की बिक्री दिखाओ', 'क्या खत्म हो गया?', 'मकान का हिसाब लगाओ', 'व्हाइट मार्बल का भाव बताओ']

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

      <ShopVoice products={products} customers={customers} examples={EXAMPLES} />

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
      <p className={`text-[13px] font-bold leading-snug ${tone === 'ink' ? 'text-white/80' : 'text-lux-muted'}`}>{label}</p>
      <p className={tone === 'ink' ? 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-[28px]' : tone === 'green' ? 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-green sm:text-[28px]' : tone === 'amber' ? 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-amber sm:text-[28px]' : 'mt-1 text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-rose sm:text-[28px]'}>{value}</p>
      <p className={tone === 'ink' ? 'mt-1 text-[12px] text-white/70' : 'mt-1 text-[12px] text-lux-muted'}>{sub}</p>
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
