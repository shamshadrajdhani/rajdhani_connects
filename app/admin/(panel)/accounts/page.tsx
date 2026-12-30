import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { ArrowRight, Wallet } from 'lucide-react'
import { SectionCard } from '@/components/admin/retail/form-ui'
import { formatIstDate } from '@/lib/retail/dates'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '@/lib/retail/types'
import { getAccountsReport } from '@/lib/server/retail-reports'

export const metadata = { title: 'पैसे का हिसाब — Rajdhani Admin' }

export default async function AccountsPage() {
  await requireAdmin()
  const report = await getAccountsReport()

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">पैसे का हिसाब · Accounts</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">किससे कितना लेना है</h1>
      </header>

      <section aria-label="पैसों का सार" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[26px] bg-lux-ink p-4 text-white">
          <p className="text-[13px] font-bold text-white/60">कुल बाकी</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight">{formatINR(report.outstandingPaise / 100)}</p>
          <p className="mt-1 text-[12px] text-white/55">{report.debtors.length} ग्राहकों से लेना है</p>
        </div>
        <div className="rounded-[26px] border border-lux-line bg-lux-card p-4">
          <p className="text-[13px] font-bold text-lux-muted">आज मिले पैसे</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-lux-green">{formatINR(report.todayReceivedPaise / 100)}</p>
          <p className="mt-1 text-[12px] text-lux-muted">नकद + ऑनलाइन</p>
        </div>
        <div className="rounded-[26px] border border-lux-line bg-lux-card p-4">
          <p className="text-[13px] font-bold text-lux-muted">इस महीने जमा</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-lux-ink">{formatINR(report.monthReceivedPaise / 100)}</p>
          <p className="mt-1 text-[12px] text-lux-muted">सभी तरीके</p>
        </div>
        <div className="rounded-[26px] border border-lux-line bg-lux-card p-4">
          <p className="text-[13px] font-bold text-lux-muted">इस महीने बिक्री</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-lux-ink">{formatINR(report.monthSalesPaise / 100)}</p>
          <p className="mt-1 text-[12px] text-lux-muted">पक्के बिल</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <SectionCard title="बकाया वाले ग्राहक" subtitle="नाम पर दबाकर पैसे दर्ज करें">
          {report.debtors.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-lux-line px-4 py-8 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-lux-green-soft text-lux-green"><Wallet className="size-6" aria-hidden="true" /></span>
              <p className="text-[16px] font-extrabold text-lux-ink">किसी का कुछ बाकी नहीं</p>
              <p className="text-[13px] text-lux-muted">सारा हिसाब साफ है।</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.debtors.map((d) => (
                <li key={d.id}>
                  <Link href={`/admin/customers/${d.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl border border-lux-line px-4 py-2.5 transition-colors hover:border-lux-gold/60 hover:bg-lux-gold-soft/40">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-extrabold text-lux-ink">{d.name}</span>
                      <span className="block text-[12.5px] text-lux-muted">{d.mobile || 'मोबाइल नहीं'} · {d.invoiceCount} बिल</span>
                    </span>
                    <span className="text-[17px] font-extrabold tabular-nums text-lux-rose">{formatINR(d.outstandingPaise / 100)}</span>
                    <ArrowRight className="size-4 shrink-0 text-lux-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="हाल में मिले पैसे" subtitle="आखिरी 25 एंट्री">
          {report.recentPayments.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी कोई भुगतान दर्ज नहीं</p>
          ) : (
            <ul className="flex flex-col divide-y divide-lux-line">
              {report.recentPayments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-bold text-lux-ink">{p.customerName || 'ग्राहक'}</span>
                    <span className="block truncate text-[12px] text-lux-muted">
                      {p.method === 'advance' ? 'अग्रिम समायोजन' : p.paymentKind === 'advance_deposit' ? `अग्रिम जमा · ${isPaymentMethod(p.method) ? PAYMENT_METHOD_LABELS[p.method] : p.method}` : isPaymentMethod(p.method) ? PAYMENT_METHOD_LABELS[p.method] : p.method} · {formatIstDate(p.paidOn)}
                      {p.invoiceNumber ? ` · ${p.invoiceNumber}` : ''}
                    </span>
                  </span>
                  <span className={p.amount < 0 ? 'text-[15px] font-extrabold tabular-nums text-lux-rose' : 'text-[15px] font-extrabold tabular-nums text-lux-green'}>{formatINR(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
