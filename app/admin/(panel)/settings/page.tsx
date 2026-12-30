import { requireAdmin } from '@/lib/server/auth'
import { SettingsForm } from '@/components/admin/retail/settings-form'
import { VoiceSettings } from '@/components/admin/retail/voice-settings'
import { listProducts } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'सेटिंग — Rajdhani Admin' }

export default async function SettingsPage() {
  await requireAdmin()
  const [settings, products] = await Promise.all([getRetailSettings(), listProducts()])
  const parentProducts = products.filter((p) => p.variantId == null).map((p) => ({ id: p.id, name: p.name, hindiName: p.hindiName, sellingPrice: p.sellingPrice, pricingUnit: p.pricingUnit }))

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">सेटिंग · Settings</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">दुकान की सेटिंग</h1>
        <p className="mt-1 text-[15px] text-lux-muted">बिल का नाम-पता, टैक्स और मकान के हिसाब के नियम।</p>
      </header>
      <SettingsForm
        voiceSettings={<div id="voice"><VoiceSettings /></div>}
        values={{
          shopName: settings.shopName,
          shopAddress: settings.shopAddress,
          shopPhone: settings.shopPhone,
          shopGstin: settings.shopGstin,
          shopLogoUrl: settings.shopLogoUrl,
          invoiceFooter: settings.invoiceFooter,
          taxEnabled: settings.taxEnabled,
          defaultLoadingCharge: settings.defaultLoadingCharge,
          defaultTaxRatePct: settings.defaultTaxRatePct,
          wastagePct: settings.estimate.wastagePct,
          adhesiveBagCoverageSqft: settings.estimate.adhesiveBagCoverageSqft,
          adhesiveBedMm: settings.estimate.adhesiveBedMm,
          adhesiveBagKg: settings.estimate.adhesiveBagKg,
          adhesiveProductId: settings.estimate.adhesiveProductId,
          groutJointMm: settings.estimate.groutJointMm,
          groutPackKg: settings.estimate.groutPackKg,
          groutProductId: settings.estimate.groutProductId,
        }}
        products={parentProducts}
      />
    </div>
  )
}
