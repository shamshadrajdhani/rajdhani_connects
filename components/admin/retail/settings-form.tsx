'use client'

import { useRef, useState, useTransition, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronRight, ImagePlus, Loader2, Save, Trash2 } from 'lucide-react'
import { saveSettingsAction, uploadRetailImageAction } from '@/app/admin/(panel)/retail-actions'
import { UNIT_LABELS, type PricingUnit } from '@/lib/retail/types'
import { Field, SectionCard, goldBtn, inputCls, selectCls } from './form-ui'

function SettingsGroup({ title, subtitle, defaultOpen, children }: { title: string; subtitle?: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className="group min-w-0 rounded-[24px] border border-lux-line bg-lux-card shadow-[0_1px_2px_rgba(24,24,27,0.04)]">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-[24px] px-4 py-3 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-[18px] font-extrabold tracking-tight text-lux-ink">{title}</span>
          {subtitle ? <span className="mt-0.5 block text-[13px] text-lux-muted">{subtitle}</span> : null}
        </span>
        <ChevronDown className="size-5 shrink-0 text-lux-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-lux-line px-4 pb-5 pt-4 sm:px-5">{children}</div>
    </details>
  )
}

export interface SettingsFormValues {
  shopName: string
  shopAddress: string
  shopPhone: string
  shopGstin: string
  shopLogoUrl: string
  invoiceFooter: string
  taxEnabled: boolean
  defaultLoadingCharge: number
  defaultTaxRatePct: number
  wastagePct: number
  adhesiveBagCoverageSqft: number
  adhesiveBedMm: number
  adhesiveBagKg: number
  adhesiveProductId: number | null
  groutJointMm: number
  groutPackKg: number
  groutProductId: number | null
}

const OTHER_SETTINGS = [
  { href: '/admin/profile', label: 'मेरी प्रोफ़ाइल' },
  { href: '/admin/admins', label: 'स्टाफ़ / एडमिन' },
  { href: '/admin/rewards-engine', label: 'इनाम की सेटिंग' },
]

export function SettingsForm({
  values,
  products,
  voiceSettings,
}: {
  voiceSettings?: ReactNode
  values: SettingsFormValues
  products: { id: number; name: string; hindiName: string | null; sellingPrice: number; pricingUnit: PricingUnit }[]
}) {
  const router = useRouter()
  const [state, setState] = useState<Record<string, string | boolean>>({
    shopName: values.shopName,
    shopAddress: values.shopAddress,
    shopPhone: values.shopPhone,
    shopGstin: values.shopGstin,
    shopLogoUrl: values.shopLogoUrl,
    invoiceFooter: values.invoiceFooter,
    taxEnabled: values.taxEnabled,
    defaultLoadingCharge: String(values.defaultLoadingCharge ?? 0),
    defaultTaxRatePct: String(values.defaultTaxRatePct),
    wastagePct: String(values.wastagePct),
    adhesiveBagCoverageSqft: String(values.adhesiveBagCoverageSqft),
    adhesiveBedMm: String(values.adhesiveBedMm),
    adhesiveBagKg: String(values.adhesiveBagKg),
    adhesiveProductId: values.adhesiveProductId ? String(values.adhesiveProductId) : '',
    groutJointMm: String(values.groutJointMm),
    groutPackKg: String(values.groutPackKg),
    groutProductId: values.groutProductId ? String(values.groutProductId) : '',
  })
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, start] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (key: string, value: string | boolean) => setState((prev) => ({ ...prev, [key]: value }))

  async function uploadLogo(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const form = new FormData()
      form.set('file', file)
      const result = await uploadRetailImageAction(form)
      if (result.ok) set('shopLogoUrl', result.url)
      else setError(result.error)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function submit() {
    setError(null)
    setMessage(null)
    start(async () => {
      const result = await saveSettingsAction({
        ...state,
        defaultLoadingCharge: Number(state.defaultLoadingCharge) || 0,
        defaultTaxRatePct: Number(state.defaultTaxRatePct) || 0,
        wastagePct: Number(state.wastagePct) || 0,
        adhesiveBagCoverageSqft: Number(state.adhesiveBagCoverageSqft) || 32.29,
        adhesiveBedMm: Number(state.adhesiveBedMm) || 3,
        adhesiveBagKg: Number(state.adhesiveBagKg) || 20,
        adhesiveProductId: state.adhesiveProductId ? Number(state.adhesiveProductId) : null,
        groutJointMm: Number(state.groutJointMm) || 0,
        groutPackKg: Number(state.groutPackKg) || 1,
        groutProductId: state.groutProductId ? Number(state.groutProductId) : null,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('सेटिंग सेव हो गई')
      router.refresh()
    })
  }

  const logo = String(state.shopLogoUrl || '')

  return (
    <div className="flex flex-col gap-5">
      <SettingsGroup title="दुकान की जानकारी" subtitle="नाम, फोन और पता" defaultOpen>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="दुकान का नाम">
            <input className={inputCls} value={String(state.shopName)} onChange={(e) => set('shopName', e.target.value)} />
          </Field>
          <Field label="फोन नंबर">
            <input className={inputCls} inputMode="tel" value={String(state.shopPhone)} onChange={(e) => set('shopPhone', e.target.value)} />
          </Field>
          <Field label="पता" className="sm:col-span-2">
            <input className={inputCls} value={String(state.shopAddress)} onChange={(e) => set('shopAddress', e.target.value)} />
          </Field>
        </div>
      </SettingsGroup>

      <SettingsGroup title="बिल और प्रिंट" subtitle="बिल पर छपने वाला लोगो और नीचे का संदेश">
        <Field label="बिल के नीचे लिखा संदेश">
          <input className={inputCls} value={String(state.invoiceFooter)} onChange={(e) => set('invoiceFooter', e.target.value)} />
        </Field>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lux-line bg-lux-canvas">
            {logo ? <img src={logo} alt="दुकान का लोगो" className="size-full object-cover" /> : <ImagePlus className="size-6 text-lux-muted" aria-hidden="true" />}
          </span>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => uploadLogo(e.target.files?.[0])} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-lux-line bg-lux-card px-4 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft">
            {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />} लोगो चुनें
          </button>
          {logo ? (
            <button type="button" onClick={() => set('shopLogoUrl', '')} className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl px-4 text-[14px] font-bold text-lux-rose hover:bg-lux-rose-soft">
              <Trash2 className="size-4" aria-hidden="true" /> हटाएं
            </button>
          ) : null}
        </div>
      </SettingsGroup>

      <SettingsGroup title="टैक्स (GST)" subtitle="GSTIN और बिल में GST">
        <div className="mb-3 max-w-sm">
          <Field label="हर बिल की लोडिंग (₹)"><input className={inputCls} inputMode="decimal" value={String(state.defaultLoadingCharge)} onChange={e=>set('defaultLoadingCharge',e.target.value)} placeholder="0"/></Field>
          <Field label="GSTIN (हो तो)">
            <input className={inputCls} value={String(state.shopGstin)} onChange={(e) => set('shopGstin', e.target.value)} />
          </Field>
        </div>
        <label className="inline-flex min-h-12 cursor-pointer items-center gap-3 text-[16px] font-bold text-lux-ink">
          <input type="checkbox" className="size-6 accent-lux-ink" checked={Boolean(state.taxEnabled)} onChange={(e) => set('taxEnabled', e.target.checked)} />
          बिल में GST जोड़ें
        </label>
        <div className="mt-3 max-w-xs">
          <Field label="डिफ़ॉल्ट GST %" hint="प्रोडक्ट में GST भरा हो तो वही लगेगा">
            <input className={inputCls} inputMode="decimal" value={String(state.defaultTaxRatePct)} onChange={(e) => set('defaultTaxRatePct', e.target.value)} />
          </Field>
        </div>
      </SettingsGroup>

      {voiceSettings ? (
        <SettingsGroup title="भाषा और आवाज" subtitle="बोलकर काम करने की भाषा और आवाज़">
          {voiceSettings}
        </SettingsGroup>
      ) : null}

      <SettingsGroup title="मकान का हिसाब" subtitle="बर्बादी %, एडहेसिव और ग्राउट की गिनती">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="बर्बादी % (wastage)" hint="5–10% साधारण, 10–15% तिरछी लगावट">
            <input className={inputCls} inputMode="decimal" value={String(state.wastagePct)} onChange={(e) => set('wastagePct', e.target.value)} />
          </Field>
          <Field label="एक एडहेसिव बैग से वर्ग फुट">
            <input className={inputCls} inputMode="decimal" value={String(state.adhesiveBagCoverageSqft)} onChange={(e) => set('adhesiveBagCoverageSqft', e.target.value)} />
          </Field>
          <Field label="एडहेसिव बेड (मिमी)">
            <input className={inputCls} inputMode="decimal" value={String(state.adhesiveBedMm)} onChange={(e) => set('adhesiveBedMm', e.target.value)} />
          </Field>
          <Field label="बैग का वज़न (किलो)">
            <input className={inputCls} inputMode="decimal" value={String(state.adhesiveBagKg)} onChange={(e) => set('adhesiveBagKg', e.target.value)} />
          </Field>
          <Field label="टाइल के बीच का गैप (मिमी)">
            <input className={inputCls} inputMode="decimal" value={String(state.groutJointMm)} onChange={(e) => set('groutJointMm', e.target.value)} />
          </Field>
          <Field label="ग्राउट पैक (किलो)">
            <input className={inputCls} inputMode="decimal" value={String(state.groutPackKg)} onChange={(e) => set('groutPackKg', e.target.value)} />
          </Field>
          <label className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
            <span className="text-[14px] font-bold text-lux-ink">एडहेसिव प्रोडक्ट</span>
            <select className={selectCls} value={String(state.adhesiveProductId)} onChange={(e) => set('adhesiveProductId', e.target.value)}>
              <option value="">— नहीं —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.hindiName || p.name} · ₹{p.sellingPrice}/{UNIT_LABELS[p.pricingUnit].short}</option>
              ))}
            </select>
          </label>
          <label className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
            <span className="text-[14px] font-bold text-lux-ink">ग्राउट प्रोडक्ट</span>
            <select className={selectCls} value={String(state.groutProductId)} onChange={(e) => set('groutProductId', e.target.value)}>
              <option value="">— नहीं —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.hindiName || p.name} · ₹{p.sellingPrice}/{UNIT_LABELS[p.pricingUnit].short}</option>
              ))}
            </select>
          </label>
        </div>
      </SettingsGroup>

      <SettingsGroup title="अन्य सेटिंग" subtitle="अपनी प्रोफ़ाइल, स्टाफ़ और इनाम के नियम">
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {OTHER_SETTINGS.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-lux-line bg-lux-canvas px-4 text-[15px] font-bold text-lux-ink hover:bg-lux-gold-soft">
                {item.label}
                <ChevronRight className="size-4 shrink-0 text-lux-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </SettingsGroup>

      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-3 text-[15px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-3 text-[15px] font-bold text-lux-green">{message}</p> : null}
      <div className="sticky bottom-3">
        <button type="button" onClick={submit} disabled={saving} className={goldBtn + ' w-full'}>
          {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Save className="size-5" aria-hidden="true" />}
          {saving ? 'सेव हो रहा है…' : 'सेटिंग सेव करें'}
        </button>
      </div>
    </div>
  )
}
