import Link from 'next/link'
import { SpeakReport } from '@/components/admin/retail/speak-report'
import { SectionCard } from '@/components/admin/retail/form-ui'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '@/lib/retail/types'
import { ShopVoice } from '@/components/admin/retail/shop-voice'
import { listCustomers } from '@/lib/server/customers'
import { listSellableProducts } from '@/lib/server/retail-products'
import { getSalesReport } from '@/lib/server/retail-reports'
import type { ReportPeriod } from '@/lib/server/retail-settings'
import { cn } from '@/lib/utils'

export const metadata = { title: 'रिपोर्ट — Rajdhani Admin' }

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: 'today', label: 'आज' },
  { value: 'week', label: 'हफ्ता' },
  { value: 'month', label: 'महीना' },
  { value: 'year', label: 'साल' },
]

const rupeesHindi = (paise: number) => {
  const rupees = Math.round(paise / 100)
  return `${rupees.toLocaleString('en-IN')} रुपये`
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period } = await searchParams
  const active: ReportPeriod = period === 'week' || period === 'month' || period === 'year' ? period : 'today'
  const [report, products, customers] = await Promise.all([getSalesReport(active), listSellableProducts(), listCustomers()])
  const periodLabel = PERIODS.find((p) => p.value === active)?.label ?? 'आज'
  const topMax = Math.max(1, ...report.topProducts.map((p) => p.amountPaise))
  const catMax = Math.max(1, ...report.categorySales.map((c) => c.amountPaise))

  const spoken = [
    `${periodLabel} की बिक्री ${rupeesHindi(report.salesPaise)} रही, ${report.invoiceCount} बिल बने।`,
    `इस दौरान ${rupeesHindi(report.receivedPaise)} जमा हुए।`,
    report.topProducts[0] ? `सबसे ज़्यादा ${report.topProducts[0].name} बिका — ${rupeesHindi(report.topProducts[0].amountPaise)}।` : '',
    report.estimatedProfitPaise != null ? `अनुमानित मुनाफ़ा ${rupeesHindi(report.estimatedProfitPaise)} है।` : '',
  ].filter(Boolean).join(' ')

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">रिपोर्ट · Reports</p>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">दुकान की बिक्री</h1>
          <p className="mt-1 text-[15px] text-lux-muted">{report.startDate} से {report.endDate} तक</p>
        </div>
        <SpeakReport text={spoken} />
      </header>

      <ShopVoice products={products} customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))} examples={['इस महीने कितना मुनाफ़ा हुआ?', 'आज कितने पैसे मिले?', 'सबसे ज़्यादा क्या बिका?', 'कुल कितना उधार है?']} />

      <nav aria-label="समय चुनें" className="grid w-full grid-cols-4 gap-1.5 rounded-[22px] border border-lux-line bg-lux-card p-1.5 sm:max-w-lg">
        {PERIODS.map((p) => (
          <Link key={p.value} href={`/admin/reports?period=${p.value}`} aria-current={active === p.value ? 'page' : undefined} className={cn('inline-flex min-h-12 items-center justify-center rounded-2xl text-[16px] font-extrabold transition-colors focus-visible:outline-4 focus-visible:outline-lux-violet', active === p.value ? 'bg-lux-ink text-white' : 'text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink')}>
            {p.label}
          </Link>
        ))}
      </nav>

      <section aria-label="बिक्री का सार" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[26px] bg-lux-ink p-4 text-white">
          <p className="text-[13px] font-bold text-white/60">बिक्री</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight">{formatINR(report.salesPaise / 100)}</p>
          <p className="mt-1 text-[12px] text-white/55">{report.invoiceCount} पक्के बिल</p>
        </div>
        <div className="rounded-[26px] border border-lux-line bg-lux-card p-4">
          <p className="text-[13px] font-bold text-lux-muted">पैसे मिले</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-lux-green">{formatINR(report.receivedPaise / 100)}</p>
          <p className="mt-1 text-[12px] text-lux-muted">औसत बिल {formatINR(report.averageBillPaise / 100)}</p>
        </div>
        <div className="rounded-[26px] border border-lux-line bg-lux-card p-4">
          <p className="text-[13px] font-bold text-lux-muted">अनुमानित मुनाफ़ा</p>
          {report.estimatedProfitPaise != null ? (
            <>
              <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-lux-ink">{formatINR(report.estimatedProfitPaise / 100)}</p>
              <p className="mt-1 text-[12px] text-lux-muted">खरीद भाव भरे प्रोडक्ट से</p>
            </>
          ) : (
            <>
              <p className="mt-1 text-[20px] font-extrabold leading-tight text-lux-muted">पता नहीं</p>
              <p className="mt-1 text-[12px] text-lux-muted">प्रोडक्ट में खरीद भाव भरें, तब मुनाफ़ा दिखेगा</p>
            </>
          )}
        </div>
        <div className="rounded-[26px] border border-lux-line bg-lux-card p-4">
          <p className="text-[13px] font-bold text-lux-muted">रद्द बिल</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-lux-rose">{report.cancelledCount}</p>
          <p className="mt-1 text-[12px] text-lux-muted">{formatINR(report.cancelledAmountPaise / 100)} के</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SectionCard title="सबसे ज़्यादा बिकने वाला सामान">
          {report.topProducts.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">इस अवधि में कोई बिल नहीं बना</p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {report.topProducts.map((p, i) => (
                <li key={`${p.name}-${i}`}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="min-w-0 truncate font-bold text-lux-ink">{p.name}</span>
                    <span className="shrink-0 font-extrabold tabular-nums text-lux-ink">{formatINR(p.amountPaise / 100)}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-lux-canvas">
                    <div className="h-full rounded-full bg-lux-gold-bright" style={{ width: `${Math.max(4, Math.round((p.amountPaise / topMax) * 100))}%` }} />
                  </div>
                  <p className="mt-1 text-[12px] text-lux-muted">मात्रा {Math.round(p.quantity * 1000) / 1000} {p.unit}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="श्रेणी के हिसाब से बिक्री">
          {report.categorySales.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">इस अवधि में कोई बिक्री नहीं</p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {report.categorySales.map((c, i) => (
                <li key={`${c.category}-${i}`}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="min-w-0 truncate font-bold text-lux-ink">{c.category}</span>
                    <span className="shrink-0 font-extrabold tabular-nums text-lux-ink">{formatINR(c.amountPaise / 100)}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-lux-canvas">
                    <div className="h-full rounded-full bg-lux-ink" style={{ width: `${Math.max(4, Math.round((c.amountPaise / catMax) * 100))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="पैसे कैसे आए" className="lg:col-span-2">
          {report.methodBreakdown.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">इस अवधि में कोई भुगतान नहीं</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {report.methodBreakdown.map((m) => (
                <li key={m.method} className="rounded-2xl bg-lux-canvas px-4 py-3">
                  <p className="text-[12.5px] font-bold text-lux-muted">{isPaymentMethod(m.method) ? PAYMENT_METHOD_LABELS[m.method] : m.method}</p>
                  <p className="mt-0.5 text-[19px] font-extrabold tabular-nums text-lux-ink">{formatINR(m.amountPaise / 100)}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <p className="text-[12px] leading-relaxed text-lux-muted">आँकड़े पक्के बिलों से हैं (UTC नहीं, भारतीय समय अनुसार)। बाकी रकम “पैसे का हिसाब” में देखें। पूरी तालिका चाहिए तो “पुराने बिल” खोलें।</p>
    </div>
  )
}
