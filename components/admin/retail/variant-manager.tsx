'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Loader2, Plus, Save } from 'lucide-react'
import { saveVariantAction } from '@/app/admin/(panel)/retail-actions'
import { feetFromMm, areaRateFor } from '@/lib/retail/units'
import { PRICING_UNITS, UNIT_LABELS, type PricingUnit } from '@/lib/retail/types'
import type { ProductVariant } from '@/lib/server/retail-products'
import { Field, inputCls, selectCls, goldBtn, secondaryBtn } from './form-ui'

type VariantState = Record<string, string | number>

function initialState(variant: ProductVariant | null, defaultUnit: PricingUnit): VariantState {
  return {
    label: variant?.label ?? '',
    sizeWidthFt: variant?.sizeWidthFt ?? feetFromMm(variant?.lengthMm),
    sizeHeightFt: variant?.sizeHeightFt ?? feetFromMm(variant?.widthMm),
    areaRateSqft: variant?.areaRateSqft ?? '',
    thicknessFt: feetFromMm(variant?.thicknessMm),
    finish: variant?.finish ?? '',
    colour: variant?.colour ?? '',
    sellingPrice: variant?.sellingPrice ?? '',
    purchasePrice: variant?.purchasePrice ?? '',
    pricingUnit: variant?.pricingUnit ?? defaultUnit,
    piecesPerBox: variant?.piecesPerBox ?? '',
    coveragePerBoxSqft: variant?.coveragePerBoxSqft ?? '',
    stockQty: '',
    minStock: variant?.minStock ?? '',
    status: variant?.status ?? 'active',
  }
}

function VariantEditor({ productId, variant, defaultUnit, areaMaterial }: { productId: number; variant: ProductVariant | null; defaultUnit: PricingUnit; areaMaterial: boolean }) {
  const router = useRouter()
  const [state, setState] = useState<VariantState>(() => initialState(variant, defaultUnit))
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, start] = useTransition()
  const set = (key: string, value: string | number) => setState((prev) => ({ ...prev, [key]: value }))

  const areaProduct=areaMaterial||state.areaRateSqft!==''||['sqft','sqm'].includes(String(state.pricingUnit))
  function submit() {
    setError(null)
    setMessage(null)
    start(async () => {
      const payload: Record<string, unknown> = { ...state, productId }
      payload.thicknessMm=state.thicknessFt===''?null:Math.round(Number(state.thicknessFt)*304.8)
      if (variant && variant.sizeWidthFt == null && state.sizeWidthFt === feetFromMm(variant.lengthMm)) { delete payload.sizeWidthFt; payload.lengthMm = variant.lengthMm }
      if (variant && variant.sizeHeightFt == null && state.sizeHeightFt === feetFromMm(variant.widthMm)) { delete payload.sizeHeightFt; payload.widthMm = variant.widthMm }
      if (variant && state.areaRateSqft === '' && variant.areaRateSqft == null) delete payload.areaRateSqft
      if (areaProduct && state.areaRateSqft==='' && !variant) {setError('प्रति वर्ग फुट भाव भरें');return}
      if (variant?.id) payload.id = variant.id
      const result = await saveVariantAction(payload)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('वेरिएंट सेव हो गया')
      if (!variant) setState(initialState(null, defaultUnit))
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="वेरिएंट का नाम" hint="जैसे: 2×4 फुट / ग्लॉसी" className="col-span-2">
          <input className={inputCls} value={String(state.label)} onChange={(e) => set('label', e.target.value)} placeholder="2×4 फुट" />
        </Field>
        {!areaProduct&&<Field label="बिक्री भाव (₹)">
          <input className={inputCls} inputMode="decimal" value={String(state.sellingPrice)} onChange={(e) => set('sellingPrice', e.target.value)} placeholder="1200" />
        </Field>}
        {areaProduct&&<Field label="बिक्री भाव (₹ प्रति वर्ग फुट)"><input className={inputCls} inputMode="decimal" value={String(state.areaRateSqft)} onChange={e=>set('areaRateSqft',e.target.value)} placeholder="27"/></Field>}
        <Field label="खरीद भाव (₹)">
          <input className={inputCls} inputMode="decimal" value={String(state.purchasePrice)} onChange={(e) => set('purchasePrice', e.target.value)} placeholder="950" />
        </Field>
        <Field label="लंबाई (फीट)">
          <input className={inputCls} inputMode="decimal" value={String(state.sizeWidthFt)} onChange={(e) => set('sizeWidthFt', e.target.value)} placeholder="2" />
        </Field>
        <Field label="चौड़ाई (फीट)">
          <input className={inputCls} inputMode="decimal" value={String(state.sizeHeightFt)} onChange={(e) => set('sizeHeightFt', e.target.value)} placeholder="4" />
        </Field>
        <Field label="मोटाई (फीट)">
          <input className={inputCls} inputMode="decimal" value={String(state.thicknessFt)} onChange={(e) => set('thicknessFt', e.target.value)} placeholder="0.03" />
        </Field>
        <Field label="फिनिश">
          <input className={inputCls} value={String(state.finish)} onChange={(e) => set('finish', e.target.value)} placeholder="Matt" />
        </Field>
        <Field label="स्टॉक इकाई">
          <select className={selectCls} value={String(state.pricingUnit)} onChange={(e) => set('pricingUnit', e.target.value)}>
            {PRICING_UNITS.map((u) => (
              <option key={u} value={u}>{UNIT_LABELS[u].hi}</option>
            ))}
          </select>
        </Field>
        <Field label="एक बॉक्स में नग">
          <input className={inputCls} inputMode="numeric" value={String(state.piecesPerBox)} onChange={(e) => set('piecesPerBox', e.target.value)} placeholder="2" />
        </Field>
        <Field label="बॉक्स में वर्ग फुट">
          <input className={inputCls} inputMode="decimal" value={String(state.coveragePerBoxSqft)} onChange={(e) => set('coveragePerBoxSqft', e.target.value)} placeholder="15.5" />
        </Field>
        {!variant ? (
          <Field label="शुरुआती स्टॉक">
            <input className={inputCls} inputMode="decimal" value={String(state.stockQty)} onChange={(e) => set('stockQty', e.target.value)} placeholder="0" />
          </Field>
        ) : null}
        <Field label="कम स्टॉक चेतावनी">
          <input className={inputCls} inputMode="decimal" value={String(state.minStock)} onChange={(e) => set('minStock', e.target.value)} placeholder="5" />
        </Field>
      </div>
      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{message}</p> : null}
      <button type="button" onClick={submit} disabled={saving} className={secondaryBtn + ' self-start'}>
        {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
        {variant ? 'वेरिएंट अपडेट करें' : 'वेरिएंट जोड़ें'}
      </button>
    </div>
  )
}

export function VariantManager({ productId, variants, defaultUnit, areaMaterial=false }: { productId: number; variants: ProductVariant[]; defaultUnit: PricingUnit; areaMaterial?:boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {variants.map((variant) => (
        <details key={variant.id} className="group rounded-2xl border border-lux-line bg-lux-canvas/60">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-bold text-lux-ink">{variant.label}</span>
              <span className="block text-[12.5px] text-lux-muted">
                ₹{areaRateFor({...variant,areaBilling:areaMaterial,tileWidthMm:variant.lengthMm,tileHeightMm:variant.widthMm},variant.sellingPrice) ?? variant.sellingPrice} / {areaMaterial||variant.areaRateSqft!=null ? 'वर्ग फुट' : UNIT_LABELS[variant.pricingUnit].hi} · स्टॉक {variant.stockQty} · {variant.status === 'active' ? 'चालू' : 'बंद'}
              </span>
            </span>
            <ChevronDown className="size-5 text-lux-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-lux-line p-4">
            <VariantEditor productId={productId} variant={variant} defaultUnit={defaultUnit} areaMaterial={areaMaterial} />
          </div>
        </details>
      ))}
      <details className="rounded-2xl border border-dashed border-lux-gold/60 bg-lux-gold-soft/40">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 text-[15px] font-bold text-lux-ink">
          <Plus className="size-5 text-lux-gold" aria-hidden="true" /> नया वेरिएंट जोड़ें (दूसरी नाप / फिनिश)
        </summary>
        <div className="border-t border-lux-gold/30 p-4">
          <VariantEditor productId={productId} variant={null} defaultUnit={defaultUnit} areaMaterial={areaMaterial} />
        </div>
      </details>
    </div>
  )
}
