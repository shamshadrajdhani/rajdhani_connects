import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { ChevronRight, Package, Plus, Settings2 } from 'lucide-react'
import { listCategories } from '@/lib/server/retail-products'

export const metadata = { title: 'सामान — Rajdhani Admin' }

export default async function ProductsHomePage() {
  await requireAdmin()
  const categories = await listCategories()
  const active = categories.filter((c) => c.status === 'active')

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">सामान · Products</p>
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">कौन सा सामान चाहिए?</h1>
          <p className="mt-1 text-[15px] leading-relaxed text-lux-muted">पहले श्रेणी चुनें — फिर उसी के प्रोडक्ट दिखेंगे।</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/products/categories" className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-lux-line bg-lux-card px-4 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft">
            <Settings2 className="size-4" aria-hidden="true" /> श्रेणी प्रबंधन
          </Link>
          <Link href="/admin/products/new" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-lux-gold-bright px-4 text-[14px] font-bold text-lux-ink">
            <Plus className="size-4" aria-hidden="true" /> नया प्रोडक्ट
          </Link>
        </div>
      </header>

      {active.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[28px] border border-dashed border-lux-line bg-lux-card px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-lux-gold-soft text-lux-gold"><Package className="size-7" aria-hidden="true" /></span>
          <p className="text-[18px] font-extrabold text-lux-ink">अभी कोई श्रेणी नहीं है</p>
          <p className="max-w-md text-[14px] text-lux-muted">श्रेणी प्रबंधन में जाकर पहली श्रेणी बनाएं (जैसे फ्लोर टाइल, मार्बल, सैनिटरी)।</p>
          <Link href="/admin/products/categories" className="inline-flex min-h-12 items-center rounded-2xl bg-lux-ink px-5 text-[15px] font-bold text-white">श्रेणी बनाएं</Link>
        </div>
      ) : (
        <section aria-label="श्रेणियाँ" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {active.map((category) => (
            <Link
              key={category.id}
              href={`/admin/products/category/${category.slug}`}
              className="group flex flex-col overflow-hidden rounded-[26px] border border-lux-line bg-lux-card transition-all hover:-translate-y-0.5 hover:border-lux-gold/60 hover:shadow-[0_16px_34px_-22px_rgba(24,24,27,0.45)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-lux-canvas">
                {category.imageUrl ? (
                  <img src={category.imageUrl} alt={category.hindiName || category.name} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                ) : (
                  <span className="flex size-full items-center justify-center text-lux-gold"><Package className="size-10" aria-hidden="true" /></span>
                )}
                <span className="absolute right-3 top-3 rounded-full bg-lux-card/95 px-3 py-1 text-[12px] font-bold text-lux-ink">{category.productCount} प्रोडक्ट</span>
              </div>
              <div className="flex items-center gap-2 p-4">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[19px] font-extrabold text-lux-ink">{category.hindiName || category.name}</span>
                  <span className="block truncate text-[12.5px] font-semibold text-lux-muted">{category.name}</span>
                </span>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lux-gold-soft text-lux-gold transition-colors group-hover:bg-lux-gold-bright group-hover:text-lux-ink" aria-hidden="true">
                  <ChevronRight className="size-5" />
                </span>
              </div>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
