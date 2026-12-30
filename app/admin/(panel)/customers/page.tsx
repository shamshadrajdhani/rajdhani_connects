import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { BookOpen, IndianRupee, ReceiptText, Search, UserPlus, Users } from 'lucide-react'
import { CustomerForm } from '@/components/admin/retail/customer-form'
import { formatINR } from '@/lib/retail/money'
import { getCustomerSummary, listCustomers } from '@/lib/server/customers'

export const metadata = { title: 'ग्राहक — Rajdhani Admin' }

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireAdmin()
  const { q, page: rawPage } = await searchParams
  const page = Math.max(1, Math.min(100000, Math.floor(Number(rawPage) || 1)))
  const size = 48
  const [customers, summary] = await Promise.all([listCustomers(q, { limit: size, offset: (page - 1) * size }), getCustomerSummary(q)])
  const totalOutstanding = summary.outstandingPaise
  const nextHref = (n: number) => `/admin/customers?q=${encodeURIComponent(q ?? '')}&page=${n}`

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">ग्राहक · Customers</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">ग्राहकों की सूची</h1>
        <p className="mt-1 text-[15px] text-lux-muted">{summary.count} ग्राहक · कुल बाकी {formatINR(totalOutstanding / 100)}</p>
      </header>

      <details className="rounded-[28px] border border-dashed border-lux-gold/60 bg-lux-gold-soft/40 p-4 sm:p-5">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-[16px] font-extrabold text-lux-ink">
          <UserPlus className="size-5 text-lux-gold" aria-hidden="true" /> नया ग्राहक जोड़ें
        </summary>
        <div className="mt-3">
          <CustomerForm />
        </div>
      </details>

      <form role="search" action="/admin/customers" className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-lux-muted" aria-hidden="true" />
          <label htmlFor="customer-search" className="sr-only">ग्राहक खोजें</label>
          <input id="customer-search" name="q" type="search" defaultValue={q ?? ''} placeholder="नाम या मोबाइल नंबर" className="h-14 w-full rounded-2xl border border-lux-line bg-lux-card pl-12 pr-4 text-[16px] font-semibold text-lux-ink outline-none placeholder:font-normal placeholder:text-lux-muted/70 focus:border-lux-violet focus:ring-4 focus:ring-lux-violet/15" />
        </div>
        <button type="submit" className="min-h-14 rounded-2xl border border-lux-line bg-lux-card px-6 text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft">खोजें</button>
      </form>

      {customers.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[28px] border border-dashed border-lux-line bg-lux-card px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-lux-gold-soft text-lux-gold"><Users className="size-7" aria-hidden="true" /></span>
          <p className="text-[18px] font-extrabold text-lux-ink">{q ? 'कोई ग्राहक नहीं मिला' : 'अभी कोई ग्राहक नहीं'}</p>
          <p className="text-[14px] text-lux-muted">ऊपर “नया ग्राहक जोड़ें” दबाकर पहला ग्राहक बनाएं।</p>
        </div>
      ) : (
        <section aria-label="ग्राहक" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {customers.map((customer) => {
            const href = `/admin/customers/${customer.id}`
            return (
              <article key={customer.id} className="flex flex-col gap-3 rounded-[24px] border border-lux-line bg-lux-card p-4 transition-colors hover:border-lux-gold/60">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-lux-gold-soft text-[17px] font-extrabold text-lux-gold" aria-hidden="true">
                    {customer.photoUrl ? <img src={customer.photoUrl} alt="" className="size-12 rounded-full object-cover" /> : customer.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[17px] font-extrabold text-lux-ink">{customer.name}</h2>
                    <p className="text-[13px] text-lux-muted">{customer.mobile || 'मोबाइल नहीं'} · {customer.invoiceCount} बिल</p>
                  </div>
                  <div className="text-right">
                    {customer.outstandingPaise > 0 ? (
                      <>
                        <span className="block text-[11.5px] font-bold text-lux-muted">बाकी</span>
                        <span className="block text-[16px] font-extrabold tabular-nums text-lux-rose">{formatINR(customer.outstandingPaise / 100)}</span>
                      </>
                    ) : (
                      <span className="rounded-full bg-lux-green-soft px-3 py-1 text-[12px] font-bold text-lux-green">हिसाब साफ</span>
                    )}
                  </div>
                </div>
                <nav aria-label={`${customer.name} के काम`} className="grid grid-cols-3 gap-2">
                  <Link href={href} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl bg-lux-ink px-2 text-center text-[13px] font-bold text-lux-card">
                    <BookOpen className="size-4" aria-hidden="true" /> ग्राहक का हिसाब
                  </Link>
                  <Link href={`${href}#payment`} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl bg-lux-green-soft px-2 text-center text-[13px] font-bold text-lux-green">
                    <IndianRupee className="size-4" aria-hidden="true" /> पैसे मिले
                  </Link>
                  <Link href={`${href}#bills`} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl border border-lux-line px-2 text-center text-[13px] font-bold text-lux-ink hover:bg-lux-gold-soft">
                    <ReceiptText className="size-4" aria-hidden="true" /> पुराने बिल
                  </Link>
                </nav>
              </article>
            )
          })}
        </section>
      )}
      <nav className="flex justify-between gap-2" aria-label="ग्राहक पेज">
        {page > 1 && <Link href={nextHref(page - 1)} className="rounded-xl border border-lux-line p-3">पिछला</Link>}
        {page * size < summary.count && <Link href={nextHref(page + 1)} className="rounded-xl border border-lux-line p-3">अगला</Link>}
      </nav>
    </div>
  )
}
