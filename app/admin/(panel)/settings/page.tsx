import { SettingsForm } from '@/components/admin/retail/settings-form'
import { SectionCard } from '@/components/admin/retail/form-ui'
import { VoiceSettings } from '@/components/admin/retail/voice-settings'
import { listProducts } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'

export const metadata = { title: 'सेटिंग — Rajdhani Admin' }

export default async function SettingsPage() {
  const [settings, products] = await Promise.all([getRetailSettings(), listProducts()])
  const parentProducts = products.filter((p) => p.variantId == null).map((p) => ({ id: p.id, name: p.name, hindiName: p.hindiName, sellingPrice: p.sellingPrice, pricingUnit: p.pricingUnit }))

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">सेटिंग · Settings</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">दुकान की सेटिंग</h1>
        <p className="mt-1 text-[15px] text-lux-muted">बिल का नाम-पता, टैक्स और मकान के हिसाब के नियम।</p>
      </header>
      <nav aria-label="सेटिंग के हिस्से" className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3">
        {[
          { href: '#shop', label: 'दुकान' },
          { href: '#tax', label: 'टैक्स' },
          { href: '#estimate', label: 'मकान का हिसाब' },
          { href: '#voice', label: 'आवाज़' },
        ].map((item) => (
          <a key={item.href} href={item.href} className="inline-flex min-h-12 shrink-0 items-center rounded-full border border-lux-line bg-lux-card px-5 text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft focus-visible:outline-4 focus-visible:outline-lux-violet">
            {item.label}
          </a>
        ))}
      </nav>
      <SectionCard id="voice" title="आवाज़ कौन समझे?"><VoiceSettings /></SectionCard>
      <SettingsForm
        values={{
          shopName: settings.shopName,
          shopAddress: settings.shopAddress,
          shopPhone: settings.shopPhone,
          shopGstin: settings.shopGstin,
          shopLogoUrl: settings.shopLogoUrl,
          invoiceFooter: settings.invoiceFooter,
          taxEnabled: settings.taxEnabled,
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
