import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { ArrowRight, House, ScrollText } from 'lucide-react'
import { EstimatorWorkspace } from '@/components/admin/retail/estimator-workspace'
import { formatIstDate } from '@/lib/retail/dates'
import { formatINR } from '@/lib/retail/money'
import { listCustomers } from '@/lib/server/customers'
import { listHouseProjects } from '@/lib/server/estimator'
import { listSellableProducts } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'मकान का हिसाब — Rajdhani Admin' }

const STATUS_LABEL: Record<string, string> = { draft: 'ड्राफ्ट', quotation: 'कोटेशन', converted: 'बिल बन गया', archived: 'बंद' }

export default async function EstimatorPage() {
  await requireAdmin()
  const [products, settings, customers, projects] = await Promise.all([listSellableProducts(), getRetailSettings(), listCustomers(), listHouseProjects(12)])
  return (
    <div className="flex flex-col gap-5">
      <EstimatorWorkspace
        products={products}
        config={settings.estimate}
        customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))}
      />

      {projects.length > 0 ? (
        <section aria-labelledby="saved-estimates" className="rounded-[28px] border border-lux-line bg-lux-card p-4 sm:p-5">
          <h2 id="saved-estimates" className="mb-3 flex items-center gap-2 text-[18px] font-extrabold text-lux-ink">
            <ScrollText className="size-5 text-lux-gold" aria-hidden="true" /> पुराने हिसाब — फिर से खोलें
          </h2>
          <ul className="flex flex-col gap-2">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/estimator/${p.id}`} className="flex min-h-16 items-center gap-3 rounded-2xl border border-lux-line px-4 py-2.5 transition-colors hover:border-lux-gold/60 hover:bg-lux-gold-soft/40">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-lux-gold-soft text-lux-gold"><House className="size-5" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-extrabold text-lux-ink">{p.title}</span>
                    <span className="block text-[12.5px] text-lux-muted">{p.projectNumber}{p.customerName ? ` · ${p.customerName}` : ''} · {p.spaceCount} जगह · {formatIstDate(p.createdAt)} · {STATUS_LABEL[p.status] ?? p.status} · संशोधन {p.revisionNo}{p.latestId !== p.id ? ' · पुराना' : ''}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[15px] font-extrabold tabular-nums text-lux-ink">{formatINR(p.totalAmount)}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-lux-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

