import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { ChevronDown, PackageCheck, PackagePlus, PackageX, TriangleAlert } from 'lucide-react'
import { StockForm } from '@/components/admin/retail/stock-form'
import { formatIstDateTime } from '@/lib/retail/dates'
import { UNIT_LABELS } from '@/lib/retail/types'
import { listInventory, listStockMovements, movementLabel, type InventoryRow } from '@/lib/server/retail-products'
import { cn } from '@/lib/utils'

export const metadata = { title: 'स्टॉक — Rajdhani Admin' }

const FILTERS = [
  { value: 'all', label: 'सारा स्टॉक' },
  { value: 'low', label: 'कम स्टॉक' },
  { value: 'out', label: 'खत्म' },
] as const

function StockRow({ row }: { row: InventoryRow }) {
  const unit = UNIT_LABELS[row.pricingUnit]
  return (
    <details className="group rounded-[24px] border border-lux-line bg-lux-card">
      <summary className="flex min-h-18 cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className="size-14 shrink-0 overflow-hidden rounded-xl bg-lux-canvas">
          {row.imageUrl ? <img src={row.imageUrl} alt="" loading="lazy" className="size-full object-cover" /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-extrabold text-lux-ink">{row.name}</span>
          <span className="block truncate text-[12.5px] text-lux-muted">
            {row.variantLabel ? `${row.variantLabel} · ` : ''}{row.categoryName || ''}
          </span>
        </span>
        <span className="text-right">
          <span className={cn('block text-[19px] font-extrabold tabular-nums leading-tight', row.status === 'out' ? 'text-lux-rose' : row.status === 'low' ? 'text-lux-amber' : 'text-lux-ink')}>
            {row.stockQty}
          </span>
          <span className="block text-[12px] font-semibold text-lux-muted">{unit.hi}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-lux-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-lux-line p-4">
        {row.status === 'out' ? (
          <p className="mb-3 flex items-center gap-2 rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose"><TriangleAlert className="size-4" aria-hidden="true" /> स्टॉक खत्म है — नया माल जोड़ें</p>
        ) : row.status === 'low' ? (
          <p className="mb-3 flex items-center gap-2 rounded-2xl bg-lux-amber-soft px-4 py-2.5 text-[14px] font-bold text-lux-amber"><TriangleAlert className="size-4" aria-hidden="true" /> स्टॉक कम है (चेतावनी {row.minStock} {unit.hi})</p>
        ) : null}
        <StockForm productId={row.productId} variantId={row.variantId} currentStock={row.stockQty} unitOptions={[row.pricingUnit]} title="स्टॉक बदलें" />
      </div>
    </details>
  )
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ filter?: string; category?: string }> }) {
  await requireAdmin()
  const { filter, category } = await searchParams
  const activeFilter = filter === 'low' || filter === 'out' ? filter : 'all'
  const [inventory, movements] = await Promise.all([listInventory(), listStockMovements(undefined, 40)])
  const categories = [...new Set(inventory.map((r) => r.categoryName).filter((c): c is string => Boolean(c)))].map((name) => {
    const items = inventory.filter((r) => r.categoryName === name)
    return { name, image: items.find((r) => r.imageUrl)?.imageUrl ?? null, total: items.length, trouble: items.filter((r) => r.status !== 'ok').length }
  })
  const activeCategory = categories.some((c) => c.name === category) ? category! : null
  const inCategory = activeCategory ? inventory.filter((r) => r.categoryName === activeCategory) : inventory
  const counts = {
    all: inCategory.length,
    low: inCategory.filter((r) => r.status === 'low').length,
    out: inCategory.filter((r) => r.status === 'out').length,
  }
  const rows = activeFilter === 'all' ? inCategory : inCategory.filter((r) => r.status === activeFilter)
  const href = (next: { filter?: string; category?: string | null }) => {
    const q = new URLSearchParams()
    const f = next.filter ?? activeFilter
    const c = next.category === undefined ? activeCategory : next.category
    if (f !== 'all') q.set('filter', f)
    if (c) q.set('category', c)
    return `/admin/inventory${q.size ? `?${q}` : ''}`
  }

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/inventory/lots" className="rounded-2xl border border-lux-line bg-lux-card p-4 font-extrabold text-lux-ink">बैच, शेड, मार्बल स्लैब और टूटा माल →</Link>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">स्टॉक · Inventory</p>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">दुकान में कितना माल है</h1>
          <p className="mt-1 text-[15px] text-lux-muted">{counts.out} सामान खत्म · {counts.low} सामान कम</p>
        </div>
        <Link href="/admin/management#purchase" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-lux-line bg-lux-card px-4 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft">
          <PackagePlus className="size-4" aria-hidden="true" /> नया माल जोड़ें
        </Link>
      </header>

      <section aria-label="स्टॉक का हाल" className="grid grid-cols-3 gap-2.5">
        {[
          { value: 'all', label: 'उपलब्ध माल', count: counts.all - counts.out, icon: PackageCheck, tone: 'bg-lux-green-soft text-lux-green' },
          { value: 'low', label: 'कम माल', count: counts.low, icon: TriangleAlert, tone: 'bg-lux-amber-soft text-lux-amber' },
          { value: 'out', label: 'खत्म माल', count: counts.out, icon: PackageX, tone: 'bg-lux-rose-soft text-lux-rose' },
        ].map((s) => (
          <Link
            key={s.value}
            href={href({ filter: s.value })}
            scroll={false}
            aria-current={activeFilter === s.value ? 'true' : undefined}
            className={cn('flex min-h-24 flex-col justify-between gap-2 rounded-[22px] p-3.5 transition-transform active:scale-[0.98] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet', s.tone, activeFilter === s.value && 'ring-2 ring-current')}
          >
            <s.icon className="size-6" aria-hidden="true" />
            <span>
              <span className="block text-[26px] font-extrabold leading-none tabular-nums text-lux-ink">{s.count}</span>
              <span className="mt-1 block text-[13px] font-bold">{s.label}</span>
            </span>
          </Link>
        ))}
      </section>

      <nav aria-label="श्रेणी" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {categories.map((c) => (
          <Link key={c.name} href={href({ category: activeCategory === c.name ? null : c.name })} scroll={false} aria-current={activeCategory === c.name ? 'true' : undefined} className={cn('flex min-h-18 items-center gap-3 rounded-[22px] border p-2.5', activeCategory === c.name ? 'border-lux-gold bg-lux-gold-soft' : 'border-lux-line bg-lux-card')}>
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-lux-canvas text-lux-muted">
              {c.image ? <img src={c.image} alt="" loading="lazy" className="size-full object-cover" /> : <PackagePlus className="size-5" aria-hidden="true" />}
            </span>
            <span className="min-w-0">
              <span className="line-clamp-2 text-[14.5px] font-extrabold leading-snug text-lux-ink">{c.name}</span>
              <span className={cn('block text-[12px] font-bold', c.trouble ? 'text-lux-rose' : 'text-lux-green')}>{c.trouble ? `${c.trouble} पर ध्यान दें` : `${c.total} ठीक`}</span>
            </span>
          </Link>
        ))}
      </nav>

      <nav aria-label="स्टॉक छाँटें" className="flex gap-1.5 self-start rounded-full border border-lux-line bg-lux-card p-1.5">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={href({ filter: f.value })}
            aria-current={activeFilter === f.value ? 'page' : undefined}
            className={cn('inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-bold transition-colors', activeFilter === f.value ? 'bg-lux-ink text-white' : 'text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink')}
          >
            {f.label}
            <span className={cn('rounded-full px-2 py-0.5 text-[12px] tabular-nums', activeFilter === f.value ? 'bg-white/15 text-white' : 'bg-lux-canvas text-lux-muted')}>{counts[f.value]}</span>
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="rounded-[28px] border border-dashed border-lux-line bg-lux-card px-6 py-12 text-center">
          <p className="text-[18px] font-extrabold text-lux-ink">{activeFilter === 'all' ? 'अभी कोई प्रोडक्ट नहीं' : 'इस सूची में कुछ नहीं — सब ठीक है'}</p>
          <p className="mt-1 text-[14px] text-lux-muted">सामान जोड़ने पर स्टॉक यहाँ दिखेगा।</p>
        </div>
      ) : (
        <section aria-label="स्टॉक सूची" className="flex flex-col gap-2.5">
          {rows.map((row) => (
            <StockRow key={`${row.productId}:${row.variantId ?? ''}`} row={row} />
          ))}
        </section>
      )}

      <section aria-labelledby="movements-heading" className="rounded-[28px] border border-lux-line bg-lux-card p-4 sm:p-5">
        <h2 id="movements-heading" className="mb-3 text-[18px] font-extrabold text-lux-ink">स्टॉक का हिसाब</h2>
        {movements.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी कोई हलचल नहीं</p>
        ) : (
          <ul className="flex flex-col divide-y divide-lux-line">
            {movements.map((m) => {
              const out = m.movementType === 'sale_out' || m.movementType === 'adjustment_out'
              return (
                <li key={m.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-bold text-lux-ink">{m.productName}</span>
                    <span className="block truncate text-[12px] text-lux-muted">{movementLabel(m.movementType)} · {formatIstDateTime(m.createdAt)}{m.adminName ? ` · ${m.adminName}` : ''}{m.note ? ` · ${m.note}` : ''}</span>
                  </span>
                  <span className={cn('shrink-0 text-[15px] font-extrabold tabular-nums', out ? 'text-lux-rose' : 'text-lux-green')}>
                    {out ? '−' : '+'}{m.quantity} {UNIT_LABELS[m.unit as keyof typeof UNIT_LABELS]?.short ?? m.unit}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
