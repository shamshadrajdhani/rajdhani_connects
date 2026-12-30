import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Phone } from 'lucide-react'
import { CustomerForm } from '@/components/admin/retail/customer-form'
import { PaymentForm } from '@/components/admin/retail/payment-form'
import { SectionCard } from '@/components/admin/retail/form-ui'
import { formatIstDate } from '@/lib/retail/dates'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '@/lib/retail/types'
import { listInvoices } from '@/lib/server/billing'
import { getCustomer, getCustomerAdvanceBalance, listPayments } from '@/lib/server/customers'

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const customerId = Number(id)
  if (!Number.isInteger(customerId) || customerId <= 0) notFound()
  const customer = await getCustomer(customerId)
  if (!customer) notFound()
  const [invoices, payments, advancePaise] = await Promise.all([listInvoices({ customerId, limit: 100 }), listPayments({ customerId, limit: 40 }), getCustomerAdvanceBalance(customerId)])
  const unpaid = invoices.filter((i) => i.status === 'final' && i.balanceAmount > 0).map((i) => ({ id: i.id, invoiceNumber: i.invoiceNumber, balanceAmount: i.balanceAmount }))

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="रास्ता">
        <Link href="/admin/customers" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[14px] font-bold text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> सभी ग्राहक
        </Link>
      </nav>

      <header className="flex flex-col gap-4 rounded-[28px] bg-lux-ink p-5 text-white shadow-[0_22px_50px_-30px_rgba(24,24,27,0.9)] sm:flex-row sm:items-center">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-lux-gold-bright text-[26px] font-black text-lux-ink" aria-hidden="true">
          {customer.name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-balance text-3xl font-extrabold tracking-tight">{customer.name}</h1>
          <p className="mt-1 text-[14px] text-white/65">{customer.mobile || 'मोबाइल नहीं'}{customer.address ? ` · ${customer.address}` : ''}</p>
        </div>
        <div className="flex gap-2 sm:flex-col sm:items-end">
          <div className="rounded-2xl bg-white/10 px-4 py-2.5 text-left sm:text-right">
            <p className="text-[11.5px] font-bold text-white/60">बाकी पैसा</p>
            <p className={customer.outstandingPaise > 0 ? 'text-[24px] font-extrabold leading-tight tabular-nums text-lux-gold-bright' : 'text-[24px] font-extrabold leading-tight tabular-nums text-white'}>{formatINR(customer.outstandingPaise / 100)}</p>
          </div>
          {customer.mobile ? (
            <a href={`tel:${customer.mobile}`} className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-lux-gold-bright px-4 text-[15px] font-bold text-lux-ink">
              <Phone className="size-4" aria-hidden="true" /> फोन करें
            </a>
          ) : null}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <div id="payment" className="scroll-mt-24">
          <SectionCard title="पैसे मिले" subtitle="ग्राहक से पैसे मिले हों तो यहाँ दर्ज करें">
            <PaymentForm customerId={customer.id} invoices={unpaid} advancePaise={advancePaise} />
          </SectionCard>
          </div>

          <div id="bills" className="scroll-mt-24">
          <SectionCard title="पुराने बिल" subtitle={`कुल ${invoices.length} बिल · पिछली खरीद`}>
            {invoices.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी कोई बिल नहीं</p>
            ) : (
              <ul className="flex flex-col divide-y divide-lux-line">
                {invoices.map((invoice) => (
                  <li key={invoice.id}>
                    <Link href={`/admin/bills/${invoice.id}`} className="flex min-h-14 items-center gap-3 py-2.5 hover:bg-lux-gold-soft/40">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-lux-ink">{invoice.invoiceNumber}</span>
                        <span className="block text-[12.5px] text-lux-muted">{formatIstDate(invoice.createdAt)} · {invoice.itemCount} सामान{invoice.status === 'cancelled' ? ' · रद्द' : ''}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-[15px] font-extrabold tabular-nums text-lux-ink">{formatINR(invoice.totalAmount)}</span>
                        {invoice.status === 'final' && invoice.balanceAmount > 0 ? <span className="block text-[12px] font-bold text-lux-rose">बाकी {formatINR(invoice.balanceAmount)}</span> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <SectionCard title="ग्राहक की जानकारी">
            <CustomerForm initial={{ id: customer.id, name: customer.name, mobile: customer.mobile, address: customer.address, notes: customer.notes }} />
          </SectionCard>

          <SectionCard title="पैसों का हिसाब" subtitle="जो पैसे मिले">
            {payments.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी कोई भुगतान दर्ज नहीं</p>
            ) : (
              <ul className="flex flex-col divide-y divide-lux-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-lux-ink">{p.method === 'advance' ? 'अग्रिम समायोजन' : p.paymentKind === 'advance_deposit' ? `अग्रिम जमा · ${isPaymentMethod(p.method) ? PAYMENT_METHOD_LABELS[p.method] : p.method}` : isPaymentMethod(p.method) ? PAYMENT_METHOD_LABELS[p.method] : p.method}{p.invoiceNumber ? ` · ${p.invoiceNumber}` : ''}</span>
                      <span className="block truncate text-[12px] text-lux-muted">{formatIstDate(p.paidOn)}{p.note ? ` · ${p.note}` : ''}</span>
                    </span>
                    <span className={p.amount < 0 ? 'text-[15px] font-extrabold tabular-nums text-lux-rose' : 'text-[15px] font-extrabold tabular-nums text-lux-green'}>{formatINR(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
