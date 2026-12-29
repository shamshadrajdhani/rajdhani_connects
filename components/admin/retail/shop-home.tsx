'use client'

import Image from 'next/image'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, CheckCircle2, Gift, LayoutGrid, Lock, Vault } from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import { type CustomerRecord, type RetailProduct } from '@/lib/retail/types'
import { HOME_FEATURES } from '@/lib/admin-features'
import { FeatureCard } from './feature-card'
import { HomeSearch } from './home-search'

export function ShopHome({
  shopName,
  summary,
  products,
  customers,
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
}) {
  const stockIssues = summary.outOfStockCount + summary.lowStockCount

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 sm:gap-6 lg:max-w-none">
      <h1 className="sr-only">{shopName} — होम</h1>

      <HomeSearch products={products} customers={customers} />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-start">
        <div className="flex flex-col gap-4">
          <section aria-labelledby="money-heading" className="rounded-[22px] bg-lux-violet-strong px-4 py-3.5 text-lux-card shadow-[0_18px_36px_-26px_rgba(28,32,84,0.9)]">
            <h2 id="money-heading" className="sr-only">आज का पैसा</h2>
            <div className="grid grid-cols-3 divide-x divide-lux-card/15">
              <Money label="आज की बिक्री" value={formatINR(summary.todaySales)} sub={`${summary.todayInvoiceCount} बिल`} />
              <Money label="आज जमा" value={formatINR(summary.todayReceived)} sub="नकद + ऑनलाइन" />
              <Money label="लेना बाकी" value={formatINR(summary.outstanding)} sub="ग्राहकों से" href="/admin/accounts" />
            </div>
            <p className="mt-3 border-t border-lux-card/15 pt-2.5 text-[12.5px] font-semibold opacity-70">कमाई और गल्ले का हिसाब: अभी उपलब्ध नहीं</p>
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
          className="group relative flex min-h-28 items-end overflow-hidden rounded-[24px] bg-lux-card shadow-[0_18px_40px_-26px_rgba(28,32,84,0.8)] transition-transform active:scale-[0.99] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet lg:min-h-full"
        >
          <Image
            src="/images/admin/sell.png"
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 45vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute inset-0 bg-lux-violet-strong/55" aria-hidden="true" />
          <span className="relative flex w-full items-center justify-between gap-3 px-5 py-4 text-lux-card">
            <span>
              <span className="block text-[24px] font-extrabold leading-tight">सामान बेचें</span>
              <span className="block text-[15px] font-semibold opacity-90">बिल बनाएं</span>
            </span>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-lux-gold-bright text-lux-violet-strong" aria-hidden="true">
              <ArrowRight className="size-6" />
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
    </div>
  )
}

function Money({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const body = (
    <>
      <span className="block truncate text-[12.5px] font-semibold opacity-80">{label}</span>
      <span className="mt-0.5 block truncate text-[19px] font-extrabold leading-tight tabular-nums tracking-tight sm:text-[22px]">{value}</span>
      {sub ? <span className="block truncate text-[11.5px] opacity-70">{sub}</span> : null}
    </>
  )
  const cls = 'min-w-0 px-2 first:pl-0 last:pr-0'
  return href ? (
    <Link href={href} className={`${cls} rounded-xl focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-gold-bright`}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
