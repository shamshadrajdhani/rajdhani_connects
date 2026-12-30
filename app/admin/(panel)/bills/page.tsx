import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { Calculator, Search } from 'lucide-react'
import { listBillDrafts, listInvoices } from '@/lib/server/billing'
import { formatINR } from '@/lib/retail/money'
import { formatIstDate } from '@/lib/retail/dates'
import { cn } from '@/lib/utils'

export const metadata = { title: 'पुराने बिल — Rajdhani Admin' }

const STATUS_LINKS = [
  { value: '', label: 'सभी' },
  { value: 'final', label: 'पक्के बिल' },
  { value: 'cancelled', label: 'रद्द' },
]

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireAdmin()
  const { q, status } = await searchParams
  const [invoices, drafts] = await Promise.all([listInvoices({ search: q, status: status === 'final' || status === 'cancelled' ? status : undefined, limit: 200 }), listBillDrafts()])
  const total = invoices.filter((i) => i.status === 'final').reduce((sum, i) => sum + i.totalAmount, 0)
  const pending = invoices.filter((i) => i.status === 'final').reduce((sum, i) => sum + i.balanceAmount, 0)

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">पुराने बिल · Bills</p>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">सारे बिल एक जगह</h1>
          <p className="mt-1 text-[15px] text-lux-muted">{invoices.length} बिल · कुल {formatINR(total)} · बाकी {formatINR(pending)}</p>
        </div>
        <Link href="/admin/billing" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lux-ink px-5 text-[16px] font-bold text-white">
          <Calculator className="size-5" aria-hidden="true" /> नया बिल
        </Link>
      </header>

      {drafts.length > 0 && !q && !status ? (
        <section aria-labelledby="drafts-heading" className="rounded-[28px] bg-lux-amber-soft p-4">
          <h2 id="drafts-heading" className="mb-3 text-[17px] font-extrabold text-lux-ink">अधूरे बिल</h2>
          <ul className="flex flex-col gap-2">
            {drafts.map((d) => (
              <li key={d.draftKey}>
                <Link href={`/admin/billing?draft=${encodeURIComponent(d.draftKey)}`} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-lux-card px-4 text-[16px] font-bold text-lux-ink">
                  <span className="min-w-0 truncate">{d.customerName || 'बिना नाम'} <span className="text-[13px] font-semibold text-lux-muted">{d.itemCount} सामान</span></span>
                  <span className="shrink-0 text-lux-violet">आगे बनाएं</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <form role="search" action="/admin/bills" className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-lux-muted" aria-hidden="true" />
          <label htmlFor="bill-search" className="sr-only">बिल खोजें</label>
          <input
            id="bill-search"
            name="q"
            defaultValue={q ?? ''}
            type="search"
            placeholder="बिल नंबर, ग्राहक का नाम या मोबाइल"
            className="h-14 w-full rounded-2xl border border-lux-line bg-lux-card pl-12 pr-4 text-[16px] font-semibold text-lux-ink outline-none placeholder:font-normal placeholder:text-lux-muted/70 focus:border-lux-violet focus:ring-4 focus:ring-lux-violet/15"
          />
        </div>
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <button type="submit" className="min-h-14 rounded-2xl border border-lux-line bg-lux-card px-6 text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft">खोजें</button>
      </form>

      <nav aria-label="बिल की स्थिति" className="flex gap-1.5 rounded-full border border-lux-line bg-lux-card p-1.5 self-start">
        {STATUS_LINKS.map((s) => {
          const href = `/admin/bills${s.value ? `?status=${s.value}${q ? `&q=${encodeURIComponent(q)}` : ''}` : q ? `?q=${encodeURIComponent(q)}` : ''}`
          const active = (status ?? '') === s.value
          return (
            <Link key={s.value || 'all'} href={href} aria-current={active ? 'page' : undefined} className={cn('inline-flex min-h-11 items-center rounded-full px-5 text-[14.5px] font-bold transition-colors', active ? 'bg-lux-ink text-white' : 'text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink')}>
              {s.label}
            </Link>
          )
        })}
      </nav>

      {invoices.length === 0 ? (
        <div className="rounded-[28px] border border-dashed border-lux-line bg-lux-card px-6 py-12 text-center">
          <p className="text-[18px] font-extrabold text-lux-ink">कोई बिल नहीं मिला</p>
          <p className="mt-1 text-[14px] text-lux-muted">{q ? 'दूसरा नाम या नंबर आज़माएं।' : 'पहला बिल बनाने के लिए “नया बिल” दबाइए।'}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              <Link
                href={`/admin/bills/${invoice.id}`}
                className={cn(
                  'flex min-h-20 items-center gap-3 rounded-[24px] border bg-lux-card px-4 py-3 transition-colors hover:border-lux-gold/60',
                  invoice.status === 'cancelled' ? 'border-lux-line opacity-70' : 'border-lux-line',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[16px] font-extrabold text-lux-ink">{invoice.customerName || 'सामान्य ग्राहक'}</span>
                    {invoice.status === 'cancelled' ? <span className="rounded-full bg-lux-rose-soft px-2.5 py-0.5 text-[12px] font-bold text-lux-rose">रद्द</span> : null}
                    {invoice.status === 'final' && invoice.paymentStatus === 'credit' ? <span className="rounded-full bg-lux-rose-soft px-2.5 py-0.5 text-[12px] font-bold text-lux-rose">उधार</span> : null}
                    {invoice.status === 'final' && invoice.paymentStatus === 'partial' ? <span className="rounded-full bg-lux-amber-soft px-2.5 py-0.5 text-[12px] font-bold text-lux-amber">कुछ बाकी</span> : null}
                    {invoice.status === 'final' && invoice.paymentStatus === 'paid' ? <span className="rounded-full bg-lux-green-soft px-2.5 py-0.5 text-[12px] font-bold text-lux-green">पूरा जमा</span> : null}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-lux-muted">{invoice.invoiceNumber} · {formatIstDate(invoice.createdAt)} · {invoice.itemCount} सामान{invoice.customerMobile ? ` · ${invoice.customerMobile}` : ''}</span>
                </span>
                <span className="text-right">
                  <span className="block text-[18px] font-extrabold tabular-nums text-lux-ink">{formatINR(invoice.totalAmount)}</span>
                  {invoice.status === 'final' && invoice.balanceAmount > 0 ? <span className="block text-[12.5px] font-bold text-lux-rose">बाकी {formatINR(invoice.balanceAmount)}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
