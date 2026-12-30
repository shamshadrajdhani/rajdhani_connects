import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, House } from 'lucide-react'
import { BillActions } from '@/components/admin/retail/bill-actions'
import { formatIstDate, formatIstDateTime } from '@/lib/retail/dates'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, UNIT_LABELS, isPaymentMethod, isPricingUnit } from '@/lib/retail/types'
import { getInvoice } from '@/lib/server/billing'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const dynamic = 'force-dynamic'

const unitLabel = (unit: string) => (isPricingUnit(unit) ? UNIT_LABELS[unit].short : unit)
const methodLabel = (method: string | null | undefined) => (isPaymentMethod(method) ? PAYMENT_METHOD_LABELS[method] : method || '')

const STATUS_PILL: Record<string, { text: string; className: string }> = {
  paid: { text: 'पूरा जमा', className: 'bg-lux-green-soft text-lux-green' },
  partial: { text: 'कुछ बाकी', className: 'bg-lux-amber-soft text-lux-amber' },
  credit: { text: 'उधार', className: 'bg-lux-rose-soft text-lux-rose' },
}

export default async function BillDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const invoiceId = Number(id)
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) notFound()
  const [invoice, settings] = await Promise.all([getInvoice(invoiceId), getRetailSettings()])
  if (!invoice) notFound()

  const pill = STATUS_PILL[invoice.paymentStatus] ?? STATUS_PILL.credit
  const shareText = [
    settings.shopName,
    `बिल नं: ${invoice.invoiceNumber}`,
    formatIstDate(invoice.createdAt),
    invoice.customerName ? `ग्राहक: ${invoice.customerName}` : '',
    '',
    ...invoice.items.map((it) => `${it.productName} — ${it.areaRateSqft!=null ? `${it.coverageSqft} वर्ग फुट` : `${it.quantity} ${unitLabel(it.unit)}`} × ₹${it.areaRateSqft??it.rate} = ₹${it.lineAmount}`),
    '',
    `लोडिंग: ₹${invoice.loadingCharge} | ट्रांसपोर्ट: ₹${invoice.transportCharge} | उतराई: ₹${invoice.unloadingCharge}`,
    `कुल: ₹${invoice.totalAmount}`,
    `जमा: ₹${invoice.receivedAmount}`,
    `बाकी: ₹${invoice.balanceAmount}`,
    settings.invoiceFooter,
  ]
    .filter((line) => line !== undefined)
    .join('\n')

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 print:hidden">
        <nav aria-label="रास्ता" className="flex flex-wrap items-center gap-2 text-[14px] font-bold text-lux-muted">
          <Link href="/admin/bills" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 hover:bg-lux-gold-soft hover:text-lux-ink">
            <ArrowLeft className="size-4" aria-hidden="true" /> पुराने बिल
          </Link>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">{invoice.invoiceNumber}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-lux-muted">
              {formatIstDateTime(invoice.createdAt)}
              {invoice.status === 'cancelled' ? <span className="rounded-full bg-lux-rose-soft px-3 py-0.5 text-[12.5px] font-bold text-lux-rose">रद्द</span> : <span className={`rounded-full px-3 py-0.5 text-[12.5px] font-bold ${pill.className}`}>{pill.text}</span>}
              {invoice.source === 'quotation' && invoice.sourceProjectId ? (
                <Link href={`/admin/estimator/${invoice.sourceProjectId}`} className="inline-flex items-center gap-1 font-bold text-lux-violet hover:underline">
                  <House className="size-4" aria-hidden="true" /> कोटेशन से बना
                </Link>
              ) : null}
            </p>
          </div>
        </div>
        {invoice.status === 'cancelled' ? (
          <p className="rounded-2xl bg-lux-rose-soft px-4 py-3 text-[14.5px] font-bold text-lux-rose">
            यह बिल रद्द हो चुका है{invoice.cancelReason ? ` — ${invoice.cancelReason}` : ''}{invoice.cancelledAt ? ` (${formatIstDateTime(invoice.cancelledAt)})` : ''}। स्टॉक वापस जुड़ गया है।
          </p>
        ) : null}
        <BillActions invoiceId={invoice.id} invoiceNumber={invoice.invoiceNumber} status={invoice.status} shareText={shareText} whatsappPhone={invoice.customerMobile} returnable={invoice.items.map((it) => ({ id: it.id, name: it.productName, unit: unitLabel(it.pricingUnit), left: Math.round((it.pricingQty - it.returnedQty) * 1000) / 1000 })).filter((it) => it.left > 0)} />
      </div>

      <article className="print-area mx-auto w-full max-w-3xl rounded-[28px] border border-lux-line bg-white p-5 text-lux-ink shadow-[0_1px_2px_rgba(24,24,27,0.04)] sm:p-8">
        <header className="flex flex-col gap-4 border-b-2 border-lux-ink pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            {settings.shopLogoUrl ? <img src={settings.shopLogoUrl} alt="" className="size-14 rounded-xl object-cover" /> : <span className="flex size-14 items-center justify-center rounded-xl bg-lux-ink text-2xl font-black text-lux-gold-bright" aria-hidden="true">{settings.shopName.slice(0, 1)}</span>}
            <div>
              <h2 className="text-[24px] font-extrabold leading-tight tracking-tight">{settings.shopName}</h2>
              {settings.shopAddress ? <p className="max-w-xs text-[13px] leading-snug text-lux-muted">{settings.shopAddress}</p> : null}
              <p className="text-[13px] font-semibold text-lux-muted">
                {settings.shopPhone ? `फोन: ${settings.shopPhone}` : ''}
                {settings.shopGstin && invoice.taxAmount > 0 ? ` · GSTIN: ${settings.shopGstin}` : ''}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-lux-gold">{invoice.taxAmount > 0 ? 'टैक्स बिल / TAX INVOICE' : 'बिल / INVOICE'}</p>
            <p className="text-[20px] font-extrabold tabular-nums">{invoice.invoiceNumber}</p>
            <p className="text-[13px] text-lux-muted">{formatIstDate(invoice.createdAt)}</p>
            {invoice.status === 'cancelled' ? <p className="mt-1 inline-block rounded-md border-2 border-rose-600 px-2 py-0.5 text-[14px] font-black uppercase tracking-widest text-rose-600">रद्द / CANCELLED</p> : null}
          </div>
        </header>

        <section className="flex flex-wrap items-start justify-between gap-3 py-4">
          <div>
            <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-lux-muted">ग्राहक</p>
            <p className="text-[18px] font-extrabold">{invoice.customerName || 'सामान्य ग्राहक'}</p>
            {invoice.customerMobile ? <p className="text-[14px] text-lux-muted">{invoice.customerMobile}</p> : null}
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-lux-muted">भुगतान</p>
            <p className="text-[15px] font-bold">{methodLabel(invoice.paymentMethod) || '—'}</p>
          </div>
        </section>

        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-y border-lux-ink text-[11.5px] uppercase tracking-[0.08em] text-lux-muted">
              <th scope="col" className="py-2 pr-2 font-bold">सामान</th>
              <th scope="col" className="py-2 px-2 text-right font-bold">मात्रा</th>
              <th scope="col" className="py-2 px-2 text-right font-bold">भाव</th>
              <th scope="col" className="py-2 pl-2 text-right font-bold">रकम</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.id} className="border-b border-lux-line align-top">
                <td className="py-2.5 pr-2">
                  <span className="block font-bold">{item.productName}</span>
                  <span className="block text-[12px] text-lux-muted">
                    {[item.brand, item.categoryName, item.sizeLabel].filter(Boolean).join(' · ')}
                    {invoice.taxAmount > 0 && item.taxRate > 0 ? ` · GST ${item.taxRate}%` : ''}
                    {item.returnedQty > 0 ? ` · वापस ${item.returnedQty} ${unitLabel(item.pricingUnit)}` : ''}
                  </span>
                </td>
                <td className="py-2.5 px-2 text-right tabular-nums">
                  <span className="block font-bold">{item.areaRateSqft!=null&&item.coverageSqft!=null?`${Math.round(item.coverageSqft*1000)/1000} वर्ग फुट`:`${item.quantity} ${unitLabel(item.unit)}`}</span>
                  {item.pieces != null ? <span className="block text-[12px] text-lux-muted">{Math.round(item.pieces)} नग</span> : null}
                  {item.areaRateSqft!=null&&item.unit!=='sqft'?<span className="block text-[12px] text-lux-muted">{item.quantity} {unitLabel(item.unit)}</span>:item.areaRateSqft==null&&item.coverageSqft!=null?<span className="block text-[12px] text-lux-muted">{Math.round(item.coverageSqft*100)/100} वर्ग फुट</span>:null}
                </td>
                <td className="py-2.5 px-2 text-right tabular-nums">{formatINR(item.areaRateSqft ?? item.rate)}<span className="block text-[12px] text-lux-muted">/ {item.areaRateSqft != null ? 'वर्ग फुट' : unitLabel(item.pricingUnit)}</span></td>
                <td className="py-2.5 pl-2 text-right font-bold tabular-nums">{formatINR(item.lineAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-4 flex justify-end">
          <dl className="flex w-full max-w-xs flex-col gap-1 text-[14px]">
            <div className="flex justify-between"><dt className="text-lux-muted">सामान का कुल</dt><dd className="tabular-nums font-semibold">{formatINR(invoice.subtotal)}</dd></div>
            {invoice.discountAmount > 0 ? (
              <div className="flex justify-between"><dt className="text-lux-muted">डिस्काउंट{invoice.discountType === 'percent' ? ` (${invoice.discountValue}%)` : ''}</dt><dd className="tabular-nums font-semibold">− {formatINR(invoice.discountAmount)}</dd></div>
            ) : null}
            {([['लोडिंग',invoice.loadingCharge],['ट्रांसपोर्ट',invoice.transportCharge],['उतराई',invoice.unloadingCharge]] as const).filter(([,v])=>v>0).map(([label,v])=><div key={label} className="flex justify-between"><dt>{label}</dt><dd>{formatINR(v)}</dd></div>)}
            {invoice.taxAmount > 0 ? <div className="flex justify-between"><dt className="text-lux-muted">GST</dt><dd className="tabular-nums font-semibold">{formatINR(invoice.taxAmount)}</dd></div> : null}
            <div className="mt-1 flex items-baseline justify-between border-t-2 border-lux-ink pt-2">
              <dt className="text-[16px] font-extrabold">कुल बिल</dt>
              <dd className="text-[26px] font-extrabold tabular-nums">{formatINR(invoice.totalAmount)}</dd>
            </div>
            {invoice.returnedAmount > 0 ? <div className="flex justify-between"><dt className="text-lux-muted">वापस आया सामान</dt><dd className="tabular-nums font-semibold">− {formatINR(invoice.returnedAmount)}</dd></div> : null}
            <div className="flex justify-between"><dt className="text-lux-muted">जमा हुए</dt><dd className="tabular-nums font-semibold">{formatINR(invoice.receivedAmount)}</dd></div>
            <div className="flex justify-between rounded-lg bg-lux-canvas px-2 py-1.5"><dt className="font-extrabold">बाकी</dt><dd className="tabular-nums font-extrabold">{formatINR(invoice.balanceAmount)}</dd></div>
          </dl>
        </section>

        {invoice.notes ? <p className="mt-4 rounded-xl bg-lux-canvas px-3 py-2 text-[13px]"><span className="font-bold">नोट:</span> {invoice.notes}</p> : null}
        <footer className="mt-5 border-t border-lux-line pt-3 text-center text-[13px] font-semibold text-lux-muted">
          {settings.invoiceFooter}
        </footer>
      </article>

      {invoice.returns.length > 0 ? (
        <section className="mx-auto w-full max-w-3xl rounded-[28px] border border-lux-line bg-lux-card p-4 print:hidden sm:p-5">
          <h2 className="mb-3 text-[17px] font-bold text-lux-ink">वापसी (क्रेडिट नोट)</h2>
          <ul className="flex flex-col divide-y divide-lux-line">
            {invoice.returns.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold text-lux-ink">{r.creditNoteNumber}</span>
                  <span className="block text-[12px] text-lux-muted">{formatIstDate(r.createdAt)} · {r.reason}{r.refundAmount > 0 ? ` · लौटाए ${formatINR(r.refundAmount)}` : ''}</span>
                </span>
                <span className="text-[15px] font-extrabold tabular-nums text-lux-rose">− {formatINR(r.totalAmount)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {invoice.payments.length > 0 ? (
        <section className="mx-auto w-full max-w-3xl rounded-[28px] border border-lux-line bg-lux-card p-4 print:hidden sm:p-5">
          <h2 className="mb-3 text-[17px] font-bold text-lux-ink">पैसों का हिसाब</h2>
          <ul className="flex flex-col divide-y divide-lux-line">
            {invoice.payments.map((payment) => (
              <li key={payment.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold text-lux-ink">{methodLabel(payment.method)}</span>
                  <span className="block text-[12px] text-lux-muted">{formatIstDate(payment.paidOn)}{payment.note ? ` · ${payment.note}` : ''}</span>
                </span>
                <span className={payment.amount < 0 ? 'text-[15px] font-extrabold tabular-nums text-lux-rose' : 'text-[15px] font-extrabold tabular-nums text-lux-green'}>{formatINR(payment.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
