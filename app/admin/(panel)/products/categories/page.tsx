import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { CategoryManager } from '@/components/admin/retail/category-manager'
import { listCategories } from '@/lib/server/retail-products'

export const metadata = { title: 'श्रेणी प्रबंधन — Rajdhani Admin' }

export default async function ProductCategoriesPage() {
  await requireAdmin()
  const categories = await listCategories()
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href="/admin/products" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[14px] font-bold text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink">
          <ArrowLeft className="size-4" aria-hidden="true" /> सामान
        </Link>
        <h1 className="mt-2 text-balance text-3xl font-extrabold tracking-tight text-lux-ink">श्रेणी प्रबंधन</h1>
        <p className="mt-1 text-[15px] text-lux-muted">हर श्रेणी की अपनी तस्वीर और हिंदी नाम रखें — सामान पहले श्रेणी से खुलेगा।</p>
      </div>
      <CategoryManager categories={categories} />
    </div>
  )
}
