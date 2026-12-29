'use client'

import { useId, useMemo, useState } from 'react'
import Link from 'next/link'
import { Mic, Package, Search, UserRound } from 'lucide-react'
import { formatINR } from '@/lib/retail/money'
import type { CustomerRecord, RetailProduct } from '@/lib/retail/types'
import { useOpenVoice } from '@/components/admin/shell/admin-shell'

type Customer = Pick<CustomerRecord, 'id' | 'name' | 'mobile'>

/** Filters the products and customers already loaded for the dashboard; no new search backend. */
export function HomeSearch({ products, customers }: { products: RetailProduct[]; customers: Customer[] }) {
  const [query, setQuery] = useState('')
  const openVoice = useOpenVoice()
  const listId = useId()
  const q = query.trim().toLowerCase()

  const results = useMemo(() => {
    if (q.length < 2) return null
    const matchedCustomers = customers
      .filter((c) => c.name.toLowerCase().includes(q) || (c.mobile ?? '').includes(q))
      .slice(0, 4)
    const matchedProducts = products
      .filter((p) => p.name.toLowerCase().includes(q) || (p.hindiName ?? '').includes(q) || (p.aliases ?? '').toLowerCase().includes(q) || (p.categoryHindiName ?? '').includes(q) || (p.categoryName ?? '').toLowerCase().includes(q))
      .slice(0, 6)
    return { matchedCustomers, matchedProducts }
  }, [q, products, customers])

  const empty = results && results.matchedCustomers.length === 0 && results.matchedProducts.length === 0

  return (
    <div className="flex flex-col gap-2">
      <div role="search" className="flex items-center gap-2">
        <label htmlFor="home-search" className="sr-only">ग्राहक या सामान खोजें</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-lux-muted" aria-hidden="true" />
          <input
            id="home-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ग्राहक या सामान खोजें"
            aria-controls={listId}
            autoComplete="off"
            className="h-14 w-full rounded-full border border-lux-line bg-lux-card pl-12 pr-4 text-[17px] text-lux-ink shadow-[0_8px_20px_-18px_rgba(28,32,84,0.6)] placeholder:text-lux-muted focus:border-lux-violet focus:outline-none focus:ring-4 focus:ring-lux-violet/15"
          />
        </div>
        <button
          type="button"
          onClick={openVoice}
          aria-label="बोलकर खोजें"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-lux-violet-soft text-lux-violet transition-colors hover:bg-lux-violet hover:text-lux-card focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet"
        >
          <Mic className="size-6" aria-hidden="true" />
        </button>
      </div>

      <div id={listId} aria-live="polite">
        {empty ? (
          <p className="rounded-2xl border border-dashed border-lux-line bg-lux-card px-4 py-4 text-center text-[15px] text-lux-muted">
            “{query}” से कुछ नहीं मिला
          </p>
        ) : results ? (
          <ul className="flex flex-col divide-y divide-lux-line overflow-hidden rounded-[22px] border border-lux-line bg-lux-card">
            {results.matchedCustomers.map((c) => (
              <li key={`c-${c.id}`}>
                <Link href={`/admin/customers/${c.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-lux-canvas">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lux-violet-soft text-lux-violet" aria-hidden="true">
                    <UserRound className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold text-lux-ink">{c.name}</span>
                    {c.mobile ? <span className="block text-[13px] tabular-nums text-lux-muted">{c.mobile}</span> : null}
                  </span>
                  <span className="text-[12px] font-bold text-lux-muted">ग्राहक</span>
                </Link>
              </li>
            ))}
            {results.matchedProducts.map((p) => (
              <li key={`p-${p.id}`}>
                <Link href={`/admin/products/item/${p.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-lux-canvas">
                  <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-lux-canvas text-lux-violet" aria-hidden="true">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- product photos come from arbitrary existing storage hosts
                      <img src={p.imageUrl} alt="" className="size-full object-cover" loading="lazy" />
                    ) : (
                      <Package className="size-5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold text-lux-ink">{p.name}</span>
                    <span className="block truncate text-[13px] text-lux-muted">{p.categoryHindiName || p.categoryName || 'सामान'}</span>
                  </span>
                  {p.sellingPrice > 0 ? (
                    <span className="text-[14px] font-extrabold tabular-nums text-lux-ink">{formatINR(p.sellingPrice)}</span>
                  ) : (
                    <span className="text-[12px] font-bold text-lux-muted">भाव सेट नहीं है</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  )
}
