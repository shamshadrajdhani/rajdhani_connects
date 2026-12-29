'use client'

import Image from 'next/image'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, CheckCircle2, Gift, LayoutGrid, Lock, Vault } from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import { type CustomerRecord, type RetailProduct } from '@/lib/retail/types'
import { HOME_FEATURES } from '@/lib/admin-features'
import { FeatureCard } from './feature-card'
import { HomeSearch } from './home-search'
import { ShopVoice } from './shop-voice'

const EXAMPLES = ['नया बिल बनाओ', 'आज की बिक्री दिखाओ', 'क्या खत्म हो गया?', 'मकान का हिसाब लगाओ', 'व्हाइट मार्बल का भाव बताओ']

const hindiDate = () =>
  new Intl.DateTimeFormat('hi-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date())

export function ShopHome({
  adminName,
  shopName,
  summary,
  products,
  customers,
  recentBills,
}: {
  adminName: string
  shopName: string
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
  const stockIssues = summary.outOfStockCount + summary.lowStockCount

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 sm:gap-6 lg:max-w-none">
      <header className="flex flex-col gap-0.5">
        <p className="text-[15px] font-semibold text-lux-muted" suppressHydrationWarning>{hindiDate()}</p>
        <h1 className="text-balance text-[28px] font-extrabold leading-tight tracking-tight text-lux-ink sm:text-4xl">
          नमस्ते, {firstName}
        </h1>
        <p className="text-[15px] font-bold text-lux-violet">{shopName}</p>
      </header>

      <HomeSearch products={products} customers={customers} />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-start">
        <div className="flex flex-col gap-5">
          <section aria-labelledby="money-heading" className="rounded-[28px] bg-lux-violet-strong p-5 text-lux-card shadow-[0_24px_48px_-28px_rgba(28,32,84,0.9)] sm:p-6">
            <h2 id="money-heading" className="sr-only">आज का पैसा</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
              <Money label="आज की बिक्री" value={formatINR(summary.todaySales)} sub={`${summary.todayInvoiceCount} बिल`} big />
              <Money label="कमाई" unavailable />
              <Money label="लेना बाकी" value={formatINR(summary.outstanding)} sub="ग्राहकों से" href="/admin/accounts" />
              <Money label="गल्ले में" unavailable />
            </div>
            <p className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-lux-card/10 px-4 py-3 text-[14px] font-semibold">
              <span>आज जमा हुए (नकद + ऑनलाइन)</span>
              <span className="text-[17px] font-extrabold tabular-nums text-lux-gold-bright">{formatINR(summary.todayReceived)}</span>
            </p>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <div
              aria-disabled="true"
              className="flex min-h-[96px] flex-col justify-between gap-2 rounded-[22px] border border-dashed border-lux-line bg-lux-card p-4 text-lux-muted"
            >
              <span className="flex items-center gap-2">
                <Vault className="size-6" aria-hidden="true" />
                <Lock className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[15px] font-extrabold leading-tight text-lux-ink">आज का गल्ला खोलें</span>
                <span className="block text-[12.5px] font-semibold">जल्द शुरू होगा</span>
              </span>
            </div>
            <Link
              href="/admin/inventory?filter=low"
              className={`flex min-h-[96px] flex-col justify-between gap-2 rounded-[22px] p-4 transition-transform active:scale-[0.98] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet ${stockIssues > 0 ? 'bg-lux-amber-soft text-lux-amber' : 'bg-lux-green-soft text-lux-green'}`}
            >
              {stockIssues > 0 ? <AlertTriangle className="size-6" aria-hidden="true" /> : <CheckCircle2 className="size-6" aria-hidden="true" />}
              <span>
                <span className="block text-[15px] font-extrabold leading-tight text-lux-ink">
                  {stockIssues > 0 ? `${stockIssues} सामान कम` : 'स्टॉक ठीक है'}
                </span>
                <span className="block text-[12.5px] font-semibold">
                  {summary.outOfStockCount > 0 ? `${summary.outOfStockCount} खत्म हो गए` : 'स्टॉक देखें'}
                </span>
              </span>
            </Link>
          </div>
        </div>

        <Link
          href="/admin/billing"
          className="group relative flex min-h-[188px] items-end overflow-hidden rounded-[28px] bg-lux-card shadow-[0_18px_40px_-26px_rgba(28,32,84,0.8)] transition-transform active:scale-[0.99] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet lg:min-h-full"
        >
          <Image
            src="/images/admin/sell.webp"
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 45vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute inset-0 bg-lux-violet-strong/55" aria-hidden="true" />
          <span className="relative flex w-full items-center justify-between gap-3 p-5 text-lux-card">
            <span>
              <span className="block text-[30px] font-extrabold leading-tight">सामान बेचें</span>
              <span className="block text-[17px] font-semibold opacity-90">बिल बनाएं</span>
            </span>
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-lux-gold-bright text-lux-violet-strong" aria-hidden="true">
              <ArrowRight className="size-7" />
            </span>
          </span>
        </Link>
      </div>

      <section aria-labelledby="features-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="features-heading" className="text-[19px] font-extrabold text-lux-ink">काम चुनें</h2>
          <Link href="/admin/all" className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-[15px] font-bold text-lux-violet hover:bg-lux-violet-soft">
            <LayoutGrid className="size-5" aria-hidden="true" />
            सारे काम
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3 lg:grid-cols-6">
          {HOME_FEATURES.map((feature) => (
            <FeatureCard key={feature.key} feature={feature} />
          ))}
        </div>
      </section>

      {summary.pendingRewards > 0 ? (
        <Link href="/admin/rewards-engine" className="flex min-h-14 items-center gap-3 rounded-[22px] bg-lux-gold-bright px-5 py-4 text-[15px] font-bold text-lux-ink">
          <Gift className="size-6 shrink-0" aria-hidden="true" />
          <span className="flex-1">इनाम में {summary.pendingRewards} काम बाकी हैं</span>
          <ArrowRight className="size-5" aria-hidden="true" />
        </Link>
      ) : null}

      <ShopVoice products={products} customers={customers} examples={EXAMPLES} />

      <section aria-labelledby="recent-bills-heading" className="rounded-[28px] border border-lux-line bg-lux-card p-4 sm:p-5">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id="recent-bills-heading" className="text-[19px] font-extrabold text-lux-ink">पिछले बिल</h2>
          <Link href="/admin/bills" className="inline-flex min-h-12 items-center rounded-full px-3 text-[15px] font-bold text-lux-violet hover:bg-lux-violet-soft">सभी बिल</Link>
        </div>
        {recentBills.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-lux-line px-5 py-6 text-center text-[15px] text-lux-muted">अभी कोई बिल नहीं बना</p>
        ) : (
          <ul className="flex flex-col divide-y divide-lux-line">
            {recentBills.map((bill) => (
              <li key={bill.id}>
                <Link href={`/admin/bills/${bill.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl px-1 transition-colors hover:bg-lux-canvas">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold text-lux-ink">{bill.customerName || 'सामान्य ग्राहक'}</span>
                    <span className="block text-[13px] text-lux-muted">{bill.invoiceNumber}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[16px] font-extrabold tabular-nums text-lux-ink">{formatINR(bill.totalAmount)}</span>
                    <PaymentStatus status={bill.paymentStatus} />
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

function PaymentStatus({ status }: { status: string }) {
  if (status === 'paid') return <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-lux-green"><CheckCircle2 className="size-3.5" aria-hidden="true" />पूरा जमा</span>
  if (status === 'partial') return <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-lux-amber"><AlertTriangle className="size-3.5" aria-hidden="true" />कुछ बाकी</span>
  return <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-lux-rose"><AlertTriangle className="size-3.5" aria-hidden="true" />उधार</span>
}

function Money({ label, value, sub, big, href, unavailable }: { label: string; value?: string; sub?: string; big?: boolean; href?: string; unavailable?: boolean }) {
  const body = (
    <>
      <span className="block text-[14px] font-semibold opacity-80">{label}</span>
      {unavailable ? (
        <span className="mt-1 block text-[15px] font-bold opacity-70">अभी उपलब्ध नहीं</span>
      ) : (
        <span className={`mt-1 block font-extrabold leading-none tabular-nums tracking-tight ${big ? 'text-[30px] sm:text-[34px]' : 'text-[24px] sm:text-[28px]'}`}>{value}</span>
      )}
      {sub ? <span className="mt-1 block text-[12.5px] opacity-75">{sub}</span> : null}
    </>
  )
  return href ? (
    <Link href={href} className="rounded-2xl focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-lux-gold-bright">{body}</Link>
  ) : (
    <div>{body}</div>
  )
}
