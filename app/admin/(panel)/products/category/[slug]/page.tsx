import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Package, Plus } from 'lucide-react'
import { listCategories, listProducts } from '@/lib/server/retail-products'
import { ProductCard } from '@/components/admin/retail/product-card'

export default async function ProductCategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const categories = await listCategories()
  const category = categories.find((c) => c.slug === slug)
  if (!category) notFound()
  const products = await listProducts({ categoryId: category.id, includeInactive: true })
  const visible = products.filter((p) => p.status === 'active')

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="रास्ता" className="flex flex-wrap items-center gap-2 text-[14px] font-bold text-lux-muted">
        <Link href="/admin/products" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 hover:bg-lux-gold-soft hover:text-lux-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> सभी श्रेणियाँ
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-lux-ink">{category.hindiName || category.name}</span>
      </nav>

      <header className="flex flex-col gap-3 rounded-[28px] border border-lux-line bg-lux-card p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="aspect-[16/9] w-full shrink-0 overflow-hidden rounded-2xl bg-lux-canvas sm:aspect-square sm:size-24">
          {category.imageUrl ? (
            <img src={category.imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-lux-gold"><Package className="size-8" aria-hidden="true" /></span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">{category.hindiName || category.name}</h1>
          <p className="mt-1 text-[14px] text-lux-muted">{category.name} · {visible.length} प्रोडक्ट</p>
        </div>
        <Link href={`/admin/products/new?category=${category.id}`} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lux-gold-bright px-5 text-[16px] font-bold text-lux-ink">
          <Plus className="size-5" aria-hidden="true" /> इस श्रेणी में नया प्रोडक्ट
        </Link>
      </header>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[28px] border border-dashed border-lux-line bg-lux-card px-6 py-12 text-center">
          <p className="text-[18px] font-extrabold text-lux-ink">इस श्रेणी में अभी कोई प्रोडक्ट नहीं</p>
          <p className="text-[14px] text-lux-muted">ऊपर “नया प्रोडक्ट” दबाकर पहला सामान जोड़ें — फोटो और भाव ज़रूर भरें।</p>
        </div>
      ) : (
        <section aria-label="प्रोडक्ट" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      )}
    </div>
  )
}
