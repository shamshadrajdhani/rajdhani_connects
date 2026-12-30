import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { listCategories } from '@/lib/server/retail-products'
import { ProductForm } from '@/components/admin/retail/product-form'

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  await requireAdmin()
  const { category } = await searchParams
  const categories = await listCategories()
  const categoryId = Number(category)

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href="/admin/products" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[14px] font-bold text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> सामान
        </Link>
        <h1 className="mt-2 text-balance text-3xl font-extrabold tracking-tight text-lux-ink">नया प्रोडक्ट जोड़ें</h1>
        <p className="mt-1 text-[15px] text-lux-muted">फोटो, हिंदी नाम और भाव ज़रूर भरें — बिल और आवाज़ दोनों इसी से चलेंगे।</p>
      </div>
      {categories.length === 0 ? (
        <div className="rounded-[28px] border border-dashed border-lux-line bg-lux-card px-6 py-10 text-center">
          <p className="text-[17px] font-extrabold text-lux-ink">पहले एक श्रेणी बनाएं</p>
          <Link href="/admin/products/categories" className="mt-3 inline-flex min-h-12 items-center rounded-2xl bg-lux-ink px-5 text-[15px] font-bold text-white">श्रेणी प्रबंधन खोलें</Link>
        </div>
      ) : (
        <ProductForm categories={categories} defaultCategoryId={Number.isInteger(categoryId) && categoryId > 0 ? categoryId : undefined} />
      )}
    </div>
  )
}
