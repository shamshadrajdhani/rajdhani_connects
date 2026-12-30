import { listBillingLots } from '@/lib/server/retail-lots'
import { requireAdmin } from '@/lib/server/auth'
import { QuickBilling } from '@/components/admin/retail/quick-billing'
import { BillingWorkspace } from '@/components/admin/retail/billing-workspace'
import { getBillDraft } from '@/lib/server/billing'
import { listCustomers } from '@/lib/server/customers'
import { listCategories, listSellableProducts } from '@/lib/server/retail-products'
import { isPricingUnit } from '@/lib/retail/types'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'नया बिल — Rajdhani Admin' }

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ product?: string; draft?: string; detail?: string; qty?: string; variant?: string; unit?: string }> }) {
  await requireAdmin()
  const { product, draft: draftKey, detail, qty, variant, unit } = await searchParams
  const [products, categories, customers, settings, draft] = await Promise.all([listSellableProducts(), listCategories(), detail === '1' || draftKey ? listCustomers() : Promise.resolve([]), getRetailSettings(), draftKey ? getBillDraft(draftKey) : null])
  const productId = Number(product)

  if (!draft && detail !== '1') return <QuickBilling defaultLoadingCharge={settings.defaultLoadingCharge} lots={await listBillingLots()} key={[product??'',variant??'',qty??'',unit??''].join(':')} products={products} categories={categories.filter(c=>c.status==='active')} defaultTaxRatePct={settings.taxEnabled ? settings.defaultTaxRatePct : null} initialProductId={Number.isInteger(productId) && productId > 0 ? productId : null} initialVariantId={variant != null && Number.isInteger(Number(variant)) && Number(variant) >= 0 ? Number(variant) : null} initialQuantity={Number(qty) > 0 && Number(qty) <= 10_000_000 ? Number(qty) : 1} initialUnit={isPricingUnit(unit) ? unit : null} />

  return (
    <BillingWorkspace
      defaultLoadingCharge={settings.defaultLoadingCharge}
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
