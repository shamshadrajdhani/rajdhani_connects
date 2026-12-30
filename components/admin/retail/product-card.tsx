import Link from 'next/link'
import { areaRateFor, feetFromMm, boxCoverageSqft } from '@/lib/retail/units'
import { ImageIcon, Package, Plus } from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import { UNIT_LABELS, type RetailProduct } from '@/lib/retail/types'
import { ListenButton } from './speak-report'

export function ProductThumbnail({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src) {
    return (
      <span className={`flex items-center justify-center bg-lux-canvas text-lux-muted ${className ?? 'aspect-[4/3] w-full rounded-2xl'}`}>
        <ImageIcon className="size-8" aria-hidden="true" />
      </span>
    )
  }
  return <img src={src} alt={alt} loading="lazy" className={`bg-lux-canvas object-cover ${className ?? 'aspect-[4/3] w-full rounded-2xl'}`} />
}

export function productSpeech(product: RetailProduct): string {
  const unit = areaRateFor(product,product.sellingPrice)!=null?'वर्ग फुट':UNIT_LABELS[product.pricingUnit].hi
  return [
    `${product.hindiName || product.name}। भाव ${areaRateFor(product,product.sellingPrice)??product.sellingPrice} रुपये प्रति ${unit}।`,
    product.piecesPerBox ? `एक बॉक्स में ${product.piecesPerBox} नग।` : '',
    product.stockQty > 0 ? `स्टॉक में ${product.stockQty} ${UNIT_LABELS[product.pricingUnit].hi}।` : 'स्टॉक खत्म है।',
  ].filter(Boolean).join(' ')
}

/** Photo-first product card with the facts a shop owner needs before billing. */
export function ProductCard({ product }: { product: RetailProduct }) {
  const unit = UNIT_LABELS[areaRateFor(product,product.sellingPrice)!=null?'sqft':product.pricingUnit]
  const stockOut = product.stockQty <= 0
  const stockLow = !stockOut && product.minStock > 0 && product.stockQty <= product.minStock
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[26px] border border-lux-line bg-lux-card shadow-[0_1px_2px_rgba(24,24,27,0.04)]">
      <Link href={`/admin/products/item/${product.id}`} className="group flex flex-1 flex-col focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet">
        <div className="relative">
          <ProductThumbnail src={product.imageUrl || product.categoryImage} alt={product.hindiName || product.name} className="aspect-[4/3] w-full" />
          <span
            className={
              stockOut
                ? 'absolute left-3 top-3 rounded-full bg-lux-rose px-3 py-1 text-[12px] font-bold text-white'
                : stockLow
                  ? 'absolute left-3 top-3 rounded-full bg-lux-amber px-3 py-1 text-[12px] font-bold text-white'
                  : 'absolute left-3 top-3 rounded-full bg-lux-card/95 px-3 py-1 text-[12px] font-bold text-lux-green'
            }
          >
            {stockOut ? 'स्टॉक खत्म' : stockLow ? 'स्टॉक कम' : `स्टॉक ${product.stockQty}`}
          </span>
          {product.variantCount ? (
            <span className="absolute right-3 top-3 rounded-full bg-lux-ink/90 px-3 py-1 text-[12px] font-bold text-white">{product.variantCount} तरह</span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-lux-gold">{product.brand || product.categoryHindiName || product.categoryName || 'सामान'}</p>
          <h3 className="line-clamp-2 text-balance text-[18px] font-extrabold leading-snug text-lux-ink">{product.hindiName || product.name}</h3>
          {product.hindiName ? <p className="line-clamp-1 text-[13px] text-lux-muted">{product.name}</p> : null}
          <div className="mt-1 flex flex-wrap items-end gap-x-3 gap-y-1">
            <p className="text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-lux-ink">{formatINR(areaRateFor(product,product.sellingPrice)??product.sellingPrice)}</p>
            <p className="pb-0.5 text-[13px] font-semibold text-lux-muted">प्रति {unit.hi}</p>
          </div>
          <dl className="mt-1 flex flex-wrap gap-1.5 text-[12.5px] font-semibold text-lux-ink/80">
            {product.tileWidthMm && product.tileHeightMm ? (
              <span className="rounded-full bg-lux-canvas px-2.5 py-1">{product.sizeWidthFt??feetFromMm(product.tileWidthMm)}×{product.sizeHeightFt??feetFromMm(product.tileHeightMm)} फीट</span>
            ) : null}
            {product.piecesPerBox ? <span className="rounded-full bg-lux-canvas px-2.5 py-1">{product.piecesPerBox} नग / बॉक्स</span> : null}
            {boxCoverageSqft(product) ? <span className="rounded-full bg-lux-canvas px-2.5 py-1">{boxCoverageSqft(product)} वर्ग फुट / बॉक्स</span> : null}
            {product.finish ? <span className="rounded-full bg-lux-canvas px-2.5 py-1">{product.finish}</span> : null}
          </dl>
        </div>
      </Link>
      <div className="flex gap-2 px-4 pb-4">
        <Link href={`/admin/billing?product=${product.id}`} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-lux-ink px-4 text-[15px] font-bold text-white hover:bg-lux-ink/90">
          <Plus className="size-4" aria-hidden="true" /> बिल बनाओ
        </Link>
        <Link href={`/admin/products/item/${product.id}#stock`} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-lux-line bg-lux-card px-4 text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft">
          <Package className="size-4" aria-hidden="true" /> स्टॉक
        </Link>
        <ListenButton text={productSpeech(product)} />
      </div>
    </article>
  )
}
