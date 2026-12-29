import { BillingWorkspace } from '@/components/admin/retail/billing-workspace'
import { getBillDraft } from '@/lib/server/billing'
import { listCustomers } from '@/lib/server/customers'
import { listCategories, listSellableProducts } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'नया बिल — Rajdhani Admin' }

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ product?: string; draft?: string }> }) {
  const { product, draft: draftKey } = await searchParams
  const [products, categories, customers, settings, draft] = await Promise.all([listSellableProducts(), listCategories(), listCustomers(), getRetailSettings(), draftKey ? getBillDraft(draftKey) : null])
  const productId = Number(product)

  return (
    <BillingWorkspace
      key={draft?.draftKey ?? 'new'}
      products={products}
      categories={categories.filter((c) => c.status === 'active').map((c) => ({ id: c.id, slug: c.slug, name: c.name, hindiName: c.hindiName, imageUrl: c.imageUrl }))}
      customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))}
      defaultTaxRatePct={settings.taxEnabled ? settings.defaultTaxRatePct : null}
      initialProductId={Number.isInteger(productId) && productId > 0 ? productId : null}
      draft={draft}
    />
  )
}
