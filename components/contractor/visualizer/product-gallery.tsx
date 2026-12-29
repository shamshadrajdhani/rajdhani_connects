'use client'

import { useEffect, useMemo, useState } from 'react'
import { Heart, Search } from 'lucide-react'
import type { Product } from '@/lib/types'

type Shelf = 'all' | 'recent' | 'favourites'
const chip = 'min-h-11 shrink-0 rounded-full border border-border px-4 text-[13px] font-semibold capitalize aria-pressed:border-brand-strong aria-pressed:bg-brand-strong aria-pressed:text-white'
const sizeOf = (p: Product) => (p.tileSizeMm ? `${p.tileSizeMm.width} × ${p.tileSizeMm.height}` : '')

export function ProductGallery({ products, value, storageKey, onPick }: { products: Product[]; value: string; storageKey: string; onPick: (id: string) => void }) {
  const [shelf, setShelf] = useState<Shelf>('all')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [size, setSize] = useState('')
  const [finish, setFinish] = useState('')
  const [kept, setKept] = useState<{ recent: string[]; favourites: string[] }>({ recent: [], favourites: [] })

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
      const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 60) : [])
      setKept({ recent: ids(raw.recent), favourites: ids(raw.favourites) })
    } catch {}
  }, [storageKey])
  const keep = (next: typeof kept) => {
    setKept(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {}
  }

  const usable = useMemo(() => products.filter((p) => p.texture), [products])
  const categories = useMemo(() => [...new Set(usable.map((p) => p.category))].filter(Boolean), [usable])
  const sizes = useMemo(() => [...new Set(usable.map(sizeOf))].filter(Boolean).sort((a, b) => parseInt(a) - parseInt(b)), [usable])
  const finishes = useMemo(() => [...new Set(usable.map((p) => p.studio?.finish ?? ''))].filter(Boolean), [usable])
  const shown = useMemo(() => {
    const term = query.toLowerCase().trim()
    const pool = shelf === 'all' ? usable : kept[shelf].flatMap((id) => usable.find((p) => p.id === id) ?? [])
    return pool.filter((p) => (!category || p.category === category) && (!size || sizeOf(p) === size) && (!finish || p.studio?.finish === finish) && (!term || [p.name, p.brand, p.category, p.description].join(' ').toLowerCase().includes(term)))
  }, [usable, shelf, kept, query, category, size, finish])

  const row = (label: string, options: string[], current: string, set: (v: string) => void) =>
    options.length > 1 ? (
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label={label}>
        {options.map((o) => <button key={o} type="button" aria-pressed={current === o} className={chip} onClick={() => set(current === o ? '' : o)}>{o.replaceAll('-', ' ')}</button>)}
      </div>
    ) : null

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-app-bg p-1" role="group" aria-label="Which tiles">
        {(['all', 'recent', 'favourites'] as const).map((s) => <button key={s} type="button" aria-pressed={shelf === s} onClick={() => setShelf(s)} className="min-h-11 rounded-xl text-[13px] font-bold capitalize text-ink-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm">{s}</button>)}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input aria-label="Search catalogue" placeholder="Search tiles, marble, brand" value={query} onChange={(e) => setQuery(e.target.value)} className="min-h-12 w-full rounded-xl border border-border bg-white pl-11 pr-3 text-base text-ink" />
      </div>
      {row('Category', categories, category, setCategory)}
      {row('Size in mm', sizes, size, setSize)}
      {row('Finish', finishes, finish, setFinish)}
      {shown.length > 0 ? (
        <div className="grid grid-cols-3 gap-2.5">
          {shown.map((p) => {
            const loved = kept.favourites.includes(p.id)
            return (
              <div key={p.id} className="relative">
                <button
                  type="button"
                  aria-pressed={p.id === value}
                  onClick={() => {
                    keep({ ...kept, recent: [p.id, ...kept.recent.filter((id) => id !== p.id)].slice(0, 20) })
                    onPick(p.id)
                  }}
                  className="block w-full overflow-hidden rounded-xl border-2 border-border text-left aria-pressed:border-brand"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src={p.texture} alt="" className="aspect-square w-full object-cover" />
                  <span className="block p-1.5"><span className="line-clamp-2 text-[12px] font-semibold leading-snug text-ink">{p.name}</span><span className="block truncate text-[11px] text-ink-muted">{sizeOf(p) ? `${sizeOf(p)} mm` : 'Size not set'}</span></span>
                </button>
                <button type="button" aria-label={`${loved ? 'Remove from' : 'Add to'} favourites: ${p.name}`} aria-pressed={loved} onClick={() => keep({ ...kept, favourites: loved ? kept.favourites.filter((id) => id !== p.id) : [p.id, ...kept.favourites].slice(0, 60) })} className="absolute right-0 top-0 flex size-11 items-center justify-center">
                  <span className="flex size-8 items-center justify-center rounded-full bg-white/90 shadow-sm"><Heart className={`size-[18px] ${loved ? 'fill-red-600 text-red-600' : 'text-ink'}`} /></span>
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="rounded-xl bg-app-bg p-4 text-[13px] text-ink-muted">{usable.length === 0 ? 'Ask the store to add flat product textures in the catalogue.' : shelf === 'favourites' ? 'Tap the heart on a tile to keep it here.' : shelf === 'recent' ? 'Tiles you try will show here.' : 'No matching tile design.'}</p>
      )}
    </div>
  )
}
