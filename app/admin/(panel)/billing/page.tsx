import { BillingWorkspace } from '@/components/admin/retail/billing-workspace'
import { listCustomers } from '@/lib/server/customers'
import { listCategories, listSellableProducts } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'नया बिल — Rajdhani Admin' }

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams
  const [products, categories, customers, settings] = await Promise.all([listSellableProducts(), listCategories(), listCustomers(), getRetailSettings()])
  const productId = Number(product)

  return (
    <BillingWorkspace
      products={products}
      categories={categories.filter((c) => c.status === 'active').map((c) => ({ id: c.id, slug: c.slug, name: c.name, hindiName: c.hindiName }))}
      customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))}
      taxEnabled={settings.taxEnabled}
      initialProductId={Number.isInteger(productId) && productId > 0 ? productId : null}
    />
  )
}
