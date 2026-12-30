import {areaRateFor} from '@/lib/retail/units'
import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Calculator, ChevronRight } from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import { billingUnitsFor } from '@/lib/retail/units'
import { UNIT_LABELS } from '@/lib/retail/types'
import { ListenButton } from '@/components/admin/retail/speak-report'
import { productSpeech } from '@/components/admin/retail/product-card'
import { ProductPhotos } from '@/components/admin/retail/product-photos'
import { movementLabel, getProduct, listCategories, listProductImages, listStockMovements, listVariants } from '@/lib/server/retail-products'
import { ProductForm } from '@/components/admin/retail/product-form'
import { VariantManager } from '@/components/admin/retail/variant-manager'
import { StockForm } from '@/components/admin/retail/stock-form'
import { SectionCard } from '@/components/admin/retail/form-ui'

export default async function ProductItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const productId = Number(id)
  if (!Number.isInteger(productId) || productId <= 0) notFound()
  const product = await getProduct(productId)
  if (!product) notFound()
  const [photos, categories, variants, movements] = await Promise.all([listProductImages(productId), listCategories(), listVariants(productId), listStockMovements(productId, 12)])
  const unit = UNIT_LABELS[areaRateFor(product,product.sellingPrice)!=null?'sqft':product.pricingUnit]
  const spec = product

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="रास्ता" className="flex flex-wrap items-center gap-2 text-[14px] font-bold text-lux-muted">
        <Link href="/admin/products" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 hover:bg-lux-gold-soft hover:text-lux-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> सामान
        </Link>
        <ChevronRight className="size-4" aria-hidden="true" />
        <Link href={`/admin/products/category/${product.categorySlug}`} className="inline-flex min-h-10 items-center rounded-full px-2 hover:bg-lux-gold-soft hover:text-lux-ink">
          {product.categoryHindiName || product.categoryName || 'श्रेणी'}
        </Link>
      </nav>

      <header className="flex flex-col gap-4 rounded-[28px] border border-lux-line bg-lux-card p-4 sm:flex-row sm:p-5">
        <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-2xl bg-lux-canvas sm:aspect-square sm:size-40">
          {product.imageUrl ? <img src={product.imageUrl} alt={product.hindiName || product.name} className="size-full object-cover" /> : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-lux-gold">{product.brand || product.categoryName}</p>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">{product.hindiName || product.name}</h1>
            <ListenButton text={productSpeech(product)} />
          </div>
          <p className="text-[14px] text-lux-muted">{product.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-[30px] font-extrabold leading-none tabular-nums tracking-tight text-lux-ink">{formatINR(areaRateFor(product,product.sellingPrice)??product.sellingPrice)}</p>
            <p className="text-[14px] font-semibold text-lux-muted">प्रति {unit.hi}</p>
            <span className={product.stockQty <= 0 ? 'rounded-full bg-lux-rose-soft px-3 py-1 text-[13px] font-bold text-lux-rose' : product.minStock > 0 && product.stockQty <= product.minStock ? 'rounded-full bg-lux-amber-soft px-3 py-1 text-[13px] font-bold text-lux-amber' : 'rounded-full bg-lux-green-soft px-3 py-1 text-[13px] font-bold text-lux-green'}>
              स्टॉक {product.stockQty} {UNIT_LABELS[product.pricingUnit].hi}
            </span>
            {product.status === 'inactive' ? <span className="rounded-full bg-stone-200 px-3 py-1 text-[13px] font-bold text-stone-600">बंद</span> : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:w-52">
          <Link href={`/admin/billing?product=${product.id}`} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lux-ink px-5 text-[16px] font-bold text-white">
            <Calculator className="size-5" aria-hidden="true" /> बिल बनाओ
          </Link>
          <Link href={`/admin/products/category/${product.categorySlug}`} className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-lux-line bg-lux-card px-5 text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft">
            वापस श्रेणी में
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ProductForm categories={categories} initial={product} />

        <div className="flex min-w-0 flex-col gap-5">
          <SectionCard title="फोटो">
            <ProductPhotos productId={product.id} name={product.hindiName || product.name} mainUrl={product.imageUrl} urls={photos} />
          </SectionCard>

          <SectionCard id="stock" title="स्टॉक" subtitle="नया माल आए या गिनती ठीक करनी हो">
            <StockForm productId={product.id} currentStock={product.stockQty} unitOptions={billingUnitsFor(spec)} />
          </SectionCard>

          <SectionCard title="वेरिएंट" subtitle="एक ही सामान की दूसरी नाप, फिनिश या भाव">
            <VariantManager productId={product.id} variants={variants} defaultUnit={product.pricingUnit} areaMaterial={product.areaBilling||product.areaRateSqft!=null} />
          </SectionCard>

          <SectionCard title="स्टॉक का हिसाब" subtitle="आखिरी 12 बदलाव">
            {movements.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-lux-line px-4 py-6 text-center text-[14px] text-lux-muted">अभी कोई बदलाव नहीं</p>
            ) : (
              <ul className="flex flex-col divide-y divide-lux-line">
                {movements.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-bold text-lux-ink">{movementLabel(m.movementType)}</span>
                      <span className="block truncate text-[12px] text-lux-muted">{m.variantId ? 'वेरिएंट · ' : ''}{m.note || '—'}{m.adminName ? ` · ${m.adminName}` : ''}</span>
                    </span>
                    <span className={m.movementType === 'sale_out' || m.movementType === 'adjustment_out' ? 'text-[15px] font-extrabold tabular-nums text-lux-rose' : 'text-[15px] font-extrabold tabular-nums text-lux-green'}>
                      {m.movementType === 'sale_out' || m.movementType === 'adjustment_out' ? '−' : '+'}
                      {m.quantity} {UNIT_LABELS[m.unit as keyof typeof UNIT_LABELS]?.short ?? m.unit}
                    </span>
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
