import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { QuotationConvert } from '@/components/admin/retail/quotation-convert'
import { PrintActions } from '@/components/admin/retail/print-actions'
import { formatIstDate } from '@/lib/retail/dates'
import { formatINR } from '@/lib/retail/money'
import { UNIT_LABELS } from '@/lib/retail/types'
import { getHouseProject, listHouseProjectHistory } from '@/lib/server/estimator'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'कोटेशन — Rajdhani Admin' }

const n = (value: number) => Math.round(value * 10) / 10

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const [project, currentShop, history] = await Promise.all([getHouseProject(id), getRetailSettings(), listHouseProjectHistory(id)])
  if (!project) notFound()
  const { result } = project
  const shop = project.quoteShop ?? currentShop
  const isDraft = project.status === 'draft'
  const latest = project.latestId === project.id
  const isIssued = !isDraft && project.snapshotVerified
  const issuedDate = project.issuedAt ?? project.createdAt
  const paidExtras = result.extras.filter((e) => e.amountPaise > 0)
  const share = [
    shop.shopName,
    `${isDraft ? 'ड्राफ्ट' : 'कोटेशन'} ${project.projectNumber} · संशोधन ${project.revisionNo} — ${project.title}`,
    `तारीख: ${formatIstDate(issuedDate)}`,
    ...(!latest ? ['पुराना संशोधन / केवल रिकॉर्ड के लिए'] : []),
    '',
    ...result.materials.map((m) => `${m.productName}: ${n(m.pricingQty)} ${UNIT_LABELS[m.pricingUnit].hi} = ${formatINR(m.amountPaise / 100)}`),
    ...paidExtras.map((e) => `${e.label}: ${e.quantity} ${e.unit} = ${formatINR(e.amountPaise / 100)}`),
    '',
    `कुल अनुमान: ${formatINR(result.totals.totalCostPaise / 100)}`,
  ].join('\n')
  const th = 'border-y border-lux-ink py-2 text-[12px] font-bold text-lux-muted'
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Link href="/admin/estimator" className="inline-flex min-h-12 items-center gap-2 rounded-xl px-3 font-bold text-lux-muted"><ArrowLeft className="size-5" aria-hidden="true" /> सारे हिसाब</Link>
        {isDraft && latest && <Link href={'/admin/estimator/' + id} className="inline-flex min-h-12 items-center rounded-xl bg-lux-ink px-4 font-bold text-white">ड्राफ्ट बदलें</Link>}
        {!isDraft && latest && project.status === 'quotation' && <Link href={'/admin/estimator/' + id + '?revise=1'} className="inline-flex min-h-12 items-center rounded-xl bg-lux-ink px-4 font-bold text-white">नया संशोधन बनाएं</Link>}
        {!latest && <Link href={'/admin/estimator/' + project.latestId} className="inline-flex min-h-12 items-center rounded-xl bg-lux-gold-soft px-4 font-bold text-lux-ink">नवीनतम संशोधन खोलें</Link>}
        {project.convertedInvoiceId && <Link href={'/admin/bills/' + project.convertedInvoiceId} className="inline-flex min-h-12 items-center rounded-xl bg-lux-gold-soft px-4 font-bold text-lux-ink">बिल देखें</Link>}
      </div>
      {!isDraft && !project.snapshotVerified && <p role="alert" className="rounded-xl bg-lux-rose-soft p-3 font-bold text-lux-rose print:hidden">पुराना सुरक्षित हिसाब अधूरा है। नीचे वर्तमान भाव से पुनर्गणना है — इसे जारी कोटेशन न मानें। नया संशोधन बनाएं।</p>}
      {isIssued && !project.quoteShop && <p className="rounded-xl bg-lux-gold-soft p-3 text-sm text-lux-ink print:hidden">पुराने रिकॉर्ड में दुकान का मूल नाम/पता सुरक्षित नहीं था; वर्तमान दुकान की जानकारी दिखाई गई है।</p>}
      {(isIssued || isDraft) && <PrintActions shareText={share} phone={project.customerMobile} />}
      <article className="print-area mx-auto w-full max-w-3xl rounded-[28px] border border-lux-line bg-white p-5 text-lux-ink sm:p-8">
        <header className="flex flex-wrap justify-between gap-3 border-b-2 border-lux-ink pb-4">
          <div>
            <h1 className="text-[24px] font-extrabold leading-tight">{shop.shopName}</h1>
            <p className="text-[13px] text-lux-muted">{[shop.shopAddress, shop.shopPhone].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[15px] font-extrabold text-lux-gold">{isDraft ? 'ड्राफ्ट / DRAFT' : !isIssued ? 'पुनर्गणना / NOT ISSUED' : 'कोटेशन / QUOTATION'}</p>
            <p className="font-bold">{project.projectNumber} · संशोधन {project.revisionNo}</p>
            <p className="text-[13px] text-lux-muted">{formatIstDate(issuedDate)}{!latest ? ' · पुराना संशोधन' : ''}</p>
          </div>
        </header>
        <p className="py-4 text-[17px] font-extrabold">{project.customerName || project.title}{project.customerMobile ? <span className="font-semibold text-lux-muted"> · {project.customerMobile}</span> : null}{project.siteLocation ? <span className="block text-[13px] font-semibold text-lux-muted">{project.siteLocation}</span> : null}</p>
        <table className="w-full text-left text-[14px]">
          <thead><tr><th className={th}>सामान</th><th className={`${th} text-right`}>मात्रा</th><th className={`${th} text-right`}>भाव</th><th className={`${th} text-right`}>रकम</th></tr></thead>
          <tbody>
            {result.materials.map((m) => (
              <tr key={`${m.productId}:${m.variantId}`} className="border-b border-lux-line align-top">
                <td className="py-2.5 pr-2 font-bold">{m.productName}<span className="thermal-hide block text-[12px] font-normal text-lux-muted">{n(m.netSqft)} वर्ग फुट जगह{m.remainingSqft ? ` · बचेगा ≈ ${n(m.remainingSqft)}` : ''}</span></td>
                <td className="whitespace-nowrap py-2.5 px-2 text-right tabular-nums">{n(m.pricingQty)} {UNIT_LABELS[m.pricingUnit].hi}{m.boxes != null && m.pricingUnit !== 'box' ? <span className="block text-[12px] text-lux-muted">{m.boxes} बॉक्स</span> : null}{m.pieces != null && m.pricingUnit !== 'piece' ? <span className="block text-[12px] text-lux-muted">{m.pieces} नग</span> : null}</td>
                <td className="py-2.5 px-2 text-right tabular-nums">{formatINR(m.rate)}</td>
                <td className="py-2.5 text-right font-bold tabular-nums">{formatINR(m.amountPaise / 100)}</td>
              </tr>
            ))}
            {result.extras.map((e) => (
              <tr key={e.key} className="border-b border-lux-line"><td className="py-2.5 font-bold">{e.label}</td><td className="py-2.5 px-2 text-right">{e.quantity} {e.unit}</td><td /><td className="py-2.5 text-right font-bold tabular-nums">{e.amountPaise > 0 ? formatINR(e.amountPaise / 100) : 'अलग से'}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={3} className="pt-3 text-[17px] font-extrabold">कुल अनुमान</td><td className="pt-3 text-right text-[22px] font-extrabold tabular-nums">{formatINR(result.totals.totalCostPaise / 100)}</td></tr></tfoot>
        </table>
        {result.unassigned.length > 0 ? <p className="mt-4 rounded-xl border border-lux-ink px-3 py-2 text-[13px]"><b>इसमें शामिल नहीं:</b> {result.unassigned.map((u) => u.label).join(', ')}</p> : null}
        <section className="thermal-hide mt-6">
          <h2 className="mb-2 text-[15px] font-extrabold">कमरे के हिसाब से</h2>
          <table className="w-full text-left text-[13px]"><tbody>
            {result.spaces.map((s, i) => (
              <tr key={s.id} className="border-b border-lux-line align-top">
                <td className="py-1.5 pr-3 font-bold">{s.name}{project.spaces[i]?.floorNo ? ` (मंज़िल ${project.spaces[i].floorNo})` : ''}{project.spaces[i]?.assumed ? <span className="block text-[12px]">⚠ साइट पर नापें</span> : null}</td>
                <td className="py-1.5">{s.lines.map((l) => `${l.label.split(' — ').pop()} ${l.surface === 'skirting' ? `${n(l.runningFt ?? 0)} र.फुट` : `${n(l.areaSqft)} वर्ग फुट`}`).join(' · ')}</td>
              </tr>
            ))}
          </tbody></table>
        </section>
        <p className="mt-5 border-t border-lux-line pt-3 text-[12.5px] text-lux-muted">यह अनुमान है, पक्का बिल नहीं। भाव इस संशोधन की तारीख के हैं। सामान लेने से पहले नाप साइट पर जांचें। बर्बादी {project.wastagePct}% जोड़ी गई है।</p>
      </article>
      {latest && isIssued && !project.convertedInvoiceId && project.status === 'quotation' && result.unassigned.length === 0 && <QuotationConvert id={id} totalPaise={result.totals.totalCostPaise} customerId={project.customerId} />}
      <section className="rounded-2xl border border-lux-line bg-lux-card p-4 print:hidden">
        <h2 className="mb-3 text-lg font-extrabold text-lux-ink">कोटेशन हिस्ट्री</h2>
        <div className="space-y-2">{history.map(h => <Link key={h.id} href={'/admin/estimator/' + h.id + (h.status === 'draft' ? '' : '/quotation')} className="flex items-center justify-between gap-2 rounded-xl border border-lux-line p-3 text-lux-ink"><span><b>संशोधन {h.revision_no} · {h.project_number}</b><span className="block text-sm text-lux-muted">{formatIstDate(h.issued_at ?? h.created_at)} · {h.status === 'draft' ? 'ड्राफ्ट' : h.status === 'converted' ? 'बिल बना' : Number(h.id) === project.latestId ? 'नवीनतम' : 'पुराना'}{Number(h.id) === id ? ' · खुला हुआ' : ''}</span></span><b>{formatINR(Number(h.total_amount))}</b></Link>)}</div>
      </section>
    </div>
  )
}

