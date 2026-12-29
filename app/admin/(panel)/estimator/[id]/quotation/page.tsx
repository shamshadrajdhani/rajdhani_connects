import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { PrintActions } from '@/components/admin/retail/print-actions'
import { formatIstDate } from '@/lib/retail/dates'
import { formatINR } from '@/lib/retail/money'
import { UNIT_LABELS } from '@/lib/retail/types'
import { getHouseProject } from '@/lib/server/estimator'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'कोटेशन — Rajdhani Admin' }

const n = (value: number) => Math.round(value * 10) / 10

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const [project, shop] = await Promise.all([getHouseProject(id), getRetailSettings()])
  if (!project) notFound()
  const { result } = project
  const paidExtras = result.extras.filter((e) => e.amountPaise > 0)
  const share = [
    shop.shopName,
    `कोटेशन ${project.projectNumber} — ${project.title}`,
    '',
    ...result.materials.map((m) => `${m.productName}: ${n(m.pricingQty)} ${UNIT_LABELS[m.pricingUnit].hi} = ${formatINR(m.amountPaise / 100)}`),
    ...paidExtras.map((e) => `${e.label}: ${e.quantity} ${e.unit} = ${formatINR(e.amountPaise / 100)}`),
    '',
    `कुल अनुमान: ${formatINR(result.totals.totalCostPaise / 100)}`,
  ].join('\n')
  const th = 'border-y border-lux-ink py-2 text-[12px] font-bold text-lux-muted'
  return (
    <div className="flex flex-col gap-5">
      <Link href={`/admin/estimator/${id}`} className="inline-flex min-h-12 items-center gap-2 self-start rounded-full px-2 text-[15px] font-bold text-lux-muted print:hidden"><ArrowLeft className="size-5" aria-hidden="true" /> हिसाब बदलें</Link>
      <PrintActions shareText={share} phone={project.customerMobile} />
      <article className="print-area mx-auto w-full max-w-3xl rounded-[28px] border border-lux-line bg-white p-5 text-lux-ink sm:p-8">
        <header className="flex flex-wrap justify-between gap-3 border-b-2 border-lux-ink pb-4">
          <div>
            <h1 className="text-[24px] font-extrabold leading-tight">{shop.shopName}</h1>
            <p className="text-[13px] text-lux-muted">{[shop.shopAddress, shop.shopPhone].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[15px] font-extrabold text-lux-gold">कोटेशन / QUOTATION</p>
            <p className="font-bold">{project.projectNumber}</p>
            <p className="text-[13px] text-lux-muted">{formatIstDate(new Date())}</p>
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
        <p className="mt-5 border-t border-lux-line pt-3 text-[12.5px] text-lux-muted">यह अनुमान है, पक्का बिल नहीं। भाव आज के हैं। सामान लेने से पहले नाप साइट पर जांचें। बर्बादी {project.wastagePct}% जोड़ी गई है।</p>
      </article>
    </div>
  )
}
