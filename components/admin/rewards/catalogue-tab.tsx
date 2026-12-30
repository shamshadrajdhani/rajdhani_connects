import Link from 'next/link'
import { StudioPanel } from '@/components/admin/studio-panel'
import { listProducts } from '@/lib/server/catalogue-admin'

/** One canonical shared catalogue. Product IDs, contractor visibility, reward points and textures remain unchanged. */
export async function CatalogueTab() {
  const products = await listProducts()
  return <>
    <section className="rounded-3xl border border-lux-line bg-lux-card p-4">
      <h2 className="text-xl font-extrabold text-lux-ink">सामान और श्रेणियाँ</h2>
      <p className="mt-2 text-sm text-lux-muted">दुकान और ठेकेदार के सामान का एक ही कैटलॉग है। फोटो, भाव, पॉइंट, स्कीम और सतह की फोटो वहीं बदलें।</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/admin/products" className="rounded-xl bg-lux-ink px-5 py-3 font-bold text-white">सामान खोलें</Link>
        <Link href="/admin/products/categories" className="rounded-xl border border-lux-line px-5 py-3 font-bold text-lux-ink">श्रेणियाँ खोलें</Link>
      </div>
    </section>
    <StudioPanel products={products}/>
  </>
}
