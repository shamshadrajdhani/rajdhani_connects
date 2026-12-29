'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Package, Search } from 'lucide-react'
import { sellableKey, type ProductRef } from '@/lib/retail/estimate'
import { formatINR } from '@/lib/retail/money'
import { UNIT_LABELS, type RetailProduct } from '@/lib/retail/types'
import { matchProducts } from '@/lib/voice/commands'
import { BottomSheet } from './bottom-sheet'
import { inputCls } from './form-ui'
import { VoiceButton } from './voice-button'

export function ProductPhoto({ product, className = 'size-16' }: { product: Pick<RetailProduct, 'imageUrl' | 'textureUrl' | 'categoryImage'> | null | undefined; className?: string }) {
  const src = product?.imageUrl || product?.textureUrl || product?.categoryImage
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" decoding="async" className={`${className} shrink-0 rounded-2xl object-cover`} />
  ) : (
    <span className={`${className} flex shrink-0 items-center justify-center rounded-2xl bg-lux-canvas text-lux-muted`}><Package className="size-6" aria-hidden="true" /></span>
  )
}

/** Chooses a product by photograph instead of a text dropdown. */
export function ProductPhotoPicker({ products, value, onChange, label }: { products: RetailProduct[]; value: ProductRef; onChange: (value: string | null) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const current = products.find((p) => sellableKey(p) === String(value ?? ''))
  const categories = useMemo(() => [...new Map(products.map((p) => [p.categorySlug ?? '', p.categoryHindiName || p.categoryName || 'अन्य']))], [products])
  const shown = useMemo(() => {
    const inCategory = products.filter((p) => category == null || (p.categorySlug ?? '') === category)
    const term = search.trim().toLowerCase()
    if (!term) return inCategory
    const plain = inCategory.filter((p) => [p.name, p.hindiName, p.aliases, p.brand].filter(Boolean).join(' ').toLowerCase().includes(term))
    return plain.length > 0 ? plain : matchProducts(term, inCategory).candidates.map((c) => c.product)
  }, [category, products, search])
  const choose = (key: string | null) => {
    onChange(key)
    setOpen(false)
    setSearch('')
  }
  return (
    <div className="min-w-0">
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-20 w-full items-center gap-3 rounded-2xl border border-lux-line bg-lux-card p-2 text-left focus-visible:outline-4 focus-visible:outline-lux-violet">
        <ProductPhoto product={current} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold text-lux-muted">{label}</span>
          <span className="line-clamp-2 text-[15.5px] font-extrabold leading-snug text-lux-ink">{current ? current.hindiName || current.name : value ? 'यह प्रोडक्ट अब नहीं है' : 'फोटो देखकर चुनें'}</span>
          {current ? <span className="block text-[13px] font-bold text-lux-gold">{formatINR(current.sellingPrice)} / {UNIT_LABELS[current.pricingUnit].hi}</span> : null}
        </span>
        <ChevronRight className="size-6 shrink-0 text-lux-muted" aria-hidden="true" />
      </button>
      <BottomSheet open={open} title={label} onClose={() => setOpen(false)}>
        <VoiceButton compact label="नाम बोलिए" onTranscript={setSearch} />
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-lux-muted" aria-hidden="true" />
          <input className={`${inputCls} pl-12`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="नाम" aria-label="प्रोडक्ट खोजें" />
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {[[null, 'सभी'] as const, ...categories].map(([slug, name]) => (
            <button key={slug ?? 'all'} type="button" aria-pressed={category === slug} onClick={() => setCategory(slug)} className={`min-h-12 shrink-0 rounded-full px-5 text-[14px] font-bold ${category === slug ? 'bg-lux-ink text-white' : 'border border-lux-line bg-lux-card text-lux-ink'}`}>{name}</button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((p) => {
            const key = sellableKey(p)
            return (
              <button key={key} type="button" onClick={() => choose(key)} aria-pressed={key === String(value ?? '')} className="overflow-hidden rounded-[22px] border-2 border-lux-line bg-lux-card text-left aria-pressed:border-lux-gold">
                <ProductPhoto product={p} className="aspect-square w-full rounded-none" />
                <span className="block p-2.5">
                  <span className="line-clamp-2 text-[14.5px] font-extrabold leading-snug">{p.hindiName || p.name}</span>
                  <span className="mt-0.5 block text-[14px] font-bold text-lux-gold">{formatINR(p.sellingPrice)} <span className="text-[12px] text-lux-muted">/ {UNIT_LABELS[p.pricingUnit].hi}</span></span>
                </span>
              </button>
            )
          })}
        </div>
        {shown.length === 0 ? <p className="py-8 text-center text-[15px] text-lux-muted">कोई सामान नहीं मिला</p> : null}
        {value ? <button type="button" onClick={() => choose(null)} className="mt-4 min-h-14 w-full rounded-2xl border border-lux-line text-[15px] font-bold text-lux-rose">इसे हटा दें</button> : null}
      </BottomSheet>
    </div>
  )
}
