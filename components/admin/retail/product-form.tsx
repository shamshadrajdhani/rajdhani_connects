'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, Loader2, Save, Trash2 } from 'lucide-react'
import { feetFromMm, isAreaMaterial, areaRateFor } from '@/lib/retail/units'
import { PRICING_UNITS, UNIT_LABELS, type CategoryCard, type PricingUnit, type RetailProduct } from '@/lib/retail/types'
import { saveProductAction, uploadRetailImageAction } from '@/app/admin/(panel)/retail-actions'
import { Field, SectionCard, goldBtn, inputCls, primaryBtn, selectCls, secondaryBtn, textareaCls } from './form-ui'

type FormState = Record<string, string | number>

export function ProductForm({
  categories,
  initial,
  defaultCategoryId,
}: {
  categories: Pick<CategoryCard, 'id' | 'name' | 'hindiName'>[]
  initial?: RetailProduct | null
  defaultCategoryId?: number
}) {
  const router = useRouter()
  const [state, setState] = useState<FormState>(() => ({
    categoryId: initial?.categoryId ?? defaultCategoryId ?? categories[0]?.id ?? '',
    name: initial?.name ?? '',
    hindiName: initial?.hindiName ?? '',
    aliases: initial?.aliases ?? '',
    brand: initial?.brand ?? '',
    unit: initial?.unit ?? '',
    subcategory: initial?.subcategory ?? '',
    material: initial?.material ?? '',
    colour: initial?.colour ?? '',
    finish: initial?.finish ?? '',
    thicknessFt: feetFromMm(initial?.thicknessMm),
    purchasePrice: initial?.purchasePrice ?? '',
    sellingPrice: initial?.sellingPrice ?? '',
    pricingUnit: initial?.pricingUnit ?? 'piece',
    piecesPerBox: initial?.piecesPerBox ?? '',
    coveragePerBoxSqft: initial?.coveragePerBoxSqft ?? '',
    sizeWidthFt: initial?.sizeWidthFt ?? feetFromMm(initial?.tileWidthMm),
    sizeHeightFt: initial?.sizeHeightFt ?? feetFromMm(initial?.tileHeightMm),
    areaRateSqft: initial?.areaRateSqft ?? '',
    stockQty: '',
    minStock: initial?.minStock ?? '',
    taxRatePct: initial?.taxRatePct ?? '',
    imageUrl: initial?.imageUrl ?? '',
    textureUrl: initial?.textureUrl ?? '',
    description: initial?.description ?? '',
    rewardPoints: initial?.rewardPoints ?? '',
    schemeLabel: initial?.schemeLabel ?? '',
    displayOrder: initial?.displayOrder ?? 0,
    status: initial?.status ?? 'active',
  }))
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, startSaving] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)

  const set = (key: string, value: string | number) => setState((prev) => ({ ...prev, [key]: value }))

  async function onPickImage(file: File | undefined, field: 'imageUrl' | 'textureUrl' = 'imageUrl') {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const form = new FormData()
      form.set('file', file)
      const result = await uploadRetailImageAction(form)
      if (result.ok) set(field, result.url)
      else setError(result.error)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const category = categories.find(c => String(c.id) === String(state.categoryId))
  const areaProduct = (!['kg','bag','rft','rm'].includes(String(state.pricingUnit)) && isAreaMaterial(category?.name, category?.hindiName, category?.slug, state.name, state.hindiName, state.material)) || ['sqft','sqm'].includes(String(state.pricingUnit)) || state.areaRateSqft !== ''
  function submit() {
    setError(null)
    setMessage(null)
    startSaving(async () => {
      const payload: Record<string, unknown> = { ...state }
      if (areaProduct && state.areaRateSqft === '' && !initial) { setError('प्रति वर्ग फुट भाव भरें'); return }
      payload.thicknessMm=state.thicknessFt===''?null:Math.round(Number(state.thicknessFt)*304.8)
      if (initial && initial.sizeWidthFt == null && state.sizeWidthFt === feetFromMm(initial.tileWidthMm)) { delete payload.sizeWidthFt; payload.tileWidthMm = initial.tileWidthMm }
      if (initial && initial.sizeHeightFt == null && state.sizeHeightFt === feetFromMm(initial.tileHeightMm)) { delete payload.sizeHeightFt; payload.tileHeightMm = initial.tileHeightMm }
      if (initial && state.areaRateSqft === '' && initial.areaRateSqft == null) delete payload.areaRateSqft
      if (initial?.id) payload.id = initial.id
      const result = await saveProductAction(payload)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('सेव हो गया')
      if (!initial?.id && typeof result.id === 'number') {
        router.push(`/admin/products/item/${result.id}`)
      }
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionCard title="मुख्य जानकारी" subtitle="जो नाम ग्राहक बोलते हैं वही लिखें">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="श्रेणी (Category)">
            <select className={selectCls} value={String(state.categoryId)} onChange={(e) => set('categoryId', e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.hindiName ? `${c.hindiName} — ${c.name}` : c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="प्रोडक्ट का नाम (English / दुकान का नाम)">
            <input className={inputCls} value={String(state.name)} onChange={(e) => set('name', e.target.value)} placeholder="जैसे: Statuario White Marble" />
          </Field>
          <Field label="हिंदी नाम" hint="बिल और आवाज़ में यही नाम बोला जाएगा">
            <input className={inputCls} value={String(state.hindiName)} onChange={(e) => set('hindiName', e.target.value)} placeholder="जैसे: व्हाइट मार्बल" />
          </Field>
          <Field label="ब्रांड">
            <input className={inputCls} value={String(state.brand)} onChange={(e) => set('brand', e.target.value)} placeholder="जैसे: Rajdhani / Furbo" />
          </Field>
          <Field label="बोलकर खोजने के अन्य नाम" hint="कॉमा लगाकर लिखें — जैसे: सफेद मार्बल, white marble" className="sm:col-span-2">
            <input className={inputCls} value={String(state.aliases)} onChange={(e) => set('aliases', e.target.value)} placeholder="सफेद मार्बल, white marble" />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="भाव और पैकिंग" subtitle="बिल का रेट यहीं से आता है">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {areaProduct ? <Field label="बिक्री भाव (₹ प्रति वर्ग फुट)" hint={initial && initial.areaRateSqft == null ? `पुराना भाव: ₹${Number(areaRateFor({...initial,areaBilling:true},initial.sellingPrice) ?? 0).toFixed(2)}/वर्ग फुट` : undefined}><input className={inputCls} inputMode="decimal" value={String(state.areaRateSqft)} onChange={e=>set('areaRateSqft',e.target.value)} placeholder="27"/></Field> : <Field label="बिक्री भाव (₹ प्रति यूनिट)">
            <input className={inputCls} inputMode="decimal" value={String(state.sellingPrice)} onChange={(e) => set('sellingPrice', e.target.value)} placeholder="85" />
          </Field>}
          <Field label="स्टॉक की इकाई">
            <select className={selectCls} value={String(state.pricingUnit)} onChange={(e) => set('pricingUnit', e.target.value as PricingUnit)}>
              {PRICING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABELS[u].hi} ({UNIT_LABELS[u].short})
                </option>
              ))}
            </select>
          </Field>
          <Field label="खरीद भाव (₹)">
            <input className={inputCls} inputMode="decimal" value={String(state.purchasePrice)} onChange={(e) => set('purchasePrice', e.target.value)} placeholder="65" />
          </Field>
          <Field label="एक बॉक्स में नग">
            <input className={inputCls} inputMode="numeric" value={String(state.piecesPerBox)} onChange={(e) => set('piecesPerBox', e.target.value)} placeholder="4" />
          </Field>
          <Field label="एक बॉक्स में वर्ग फुट" hint="खाली छोड़ें तो नाप से अपने आप बनेगा">
            {Number(state.sizeWidthFt)>0&&Number(state.sizeHeightFt)>0&&Number(state.piecesPerBox)>0?<p className="font-extrabold text-lg">{Number(state.sizeWidthFt)*Number(state.sizeHeightFt)*Number(state.piecesPerBox)} वर्ग फुट</p>:<input className={inputCls} inputMode="decimal" value={String(state.coveragePerBoxSqft)} onChange={(e) => set('coveragePerBoxSqft', e.target.value)} placeholder="16" />}
          </Field>
          <Field label="GST %">
            <input className={inputCls} inputMode="decimal" value={String(state.taxRatePct)} onChange={(e) => set('taxRatePct', e.target.value)} placeholder="18" />
          </Field>
          {!initial ? (
            <Field label="अभी स्टॉक में कितना है?" hint={`${UNIT_LABELS[state.pricingUnit as PricingUnit].hi} में`}>
              <input className={inputCls} inputMode="decimal" value={String(state.stockQty)} onChange={(e) => set('stockQty', e.target.value)} placeholder="0" />
            </Field>
          ) : null}
          <Field label="कम स्टॉक की चेतावनी" hint="इससे कम बचने पर याद दिलाएगा">
            <input className={inputCls} inputMode="decimal" value={String(state.minStock)} onChange={(e) => set('minStock', e.target.value)} placeholder="10" />
          </Field>
        </div>
        <div className="mt-4 rounded-2xl bg-lux-gold-soft px-4 py-3 text-[13px] font-semibold leading-relaxed text-lux-ink">
          उदाहरण: 2×2 फुट टाइल = 4 वर्ग फुट। एक बॉक्स में 4 नग = 16 वर्ग फुट। भाव ₹27 प्रति वर्ग फुट हो तो 16 वर्ग फुट का बिल ₹432 होगा।
        </div>
      </SectionCard>

      <SectionCard title="नाप (टाइल / स्लैब के लिए)">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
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
            <input className={inputCls} value={String(state.finish)} onChange={(e) => set('finish', e.target.value)} placeholder="Glossy / Matt" />
          </Field>
          <Field label="रंग">
            <input className={inputCls} value={String(state.colour)} onChange={(e) => set('colour', e.target.value)} placeholder="White" />
          </Field>
          <Field label="मटीरियल">
            <input className={inputCls} value={String(state.material)} onChange={(e) => set('material', e.target.value)} placeholder="Marble / Vitrified" />
          </Field>
          <Field label="उप-श्रेणी">
            <input className={inputCls} value={String(state.subcategory)} onChange={(e) => set('subcategory', e.target.value)} placeholder="Floor tile" />
          </Field>
          <Field label="इकाई (पुराना टेक्स्ट)">
            <input className={inputCls} value={String(state.unit)} onChange={(e) => set('unit', e.target.value)} placeholder="per box (4 pcs)" />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="फोटो" subtitle="असली फोटो लगाएं — ग्राहक और आप दोनों को पहचानने में आसानी होगी">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="relative flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lux-line bg-lux-canvas sm:w-56">
            {state.imageUrl ? (
              <img src={String(state.imageUrl)} alt="प्रोडक्ट फोटो" className="size-full object-cover" />
            ) : (
              <ImagePlus className="size-8 text-lux-muted" aria-hidden="true" />
            )}
          </div>
          <div className="flex flex-1 flex-col gap-3">
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => onPickImage(e.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className={secondaryBtn}>
              {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-5" aria-hidden="true" />}
              {uploading ? 'फोटो अपलोड हो रही है…' : state.imageUrl ? 'दूसरी फोटो चुनें' : 'फोटो चुनें'}
            </button>
            {state.imageUrl ? (
              <button type="button" onClick={() => set('imageUrl', '')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[14px] font-bold text-lux-rose hover:bg-lux-rose-soft">
                <Trash2 className="size-4" aria-hidden="true" /> फोटो हटाएं
              </button>
            ) : null}
            <Field label="या फोटो का पता (URL)">
              <input className={inputCls} value={String(state.imageUrl)} onChange={(e) => set('imageUrl', e.target.value)} placeholder="/images/products/tiles.png" />
            </Field>
          </div>
        </div>
      </SectionCard>

      <details className="rounded-2xl border border-lux-line bg-lux-card p-4">
        <summary className="cursor-pointer min-h-12 font-extrabold text-lux-ink">ठेकेदार कैटलॉग / Visualizer की सेटिंग</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="स्कीम का नाम"><input className={inputCls} value={String(state.schemeLabel)} onChange={e=>set('schemeLabel',e.target.value)}/></Field>
          <Field label="दिखाने का क्रम"><input className={inputCls} inputMode="numeric" value={String(state.displayOrder)} onChange={e=>set('displayOrder',e.target.value)}/></Field>
          <Field label="टाइल सतह की सीधी फोटो"><input type="file" accept="image/*" disabled={uploading} onChange={e=>void onPickImage(e.target.files?.[0],'textureUrl')}/></Field>
          {state.textureUrl&&<div><img src={String(state.textureUrl)} alt="टाइल की सतह" className="size-24 rounded-xl object-cover"/><button type="button" className={secondaryBtn} onClick={()=>set('textureUrl','')}>सतह की फोटो हटाएं</button></div>}
          <Field label="सतह की फोटो का पता" className="sm:col-span-2"><input className={inputCls} value={String(state.textureUrl)} onChange={e=>set('textureUrl',e.target.value)}/></Field>
        </div>
      </details>
      <SectionCard title="और जानकारी">
        <Field label="विवरण">
          <textarea className={textareaCls} value={String(state.description)} onChange={(e) => set('description', e.target.value)} placeholder="प्रोडक्ट के बारे में छोटी जानकारी" />
        </Field>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <Field label="ठेकेदार इनाम पॉइंट (वैकल्पिक)">
            <input className={inputCls} inputMode="numeric" value={String(state.rewardPoints)} onChange={(e) => set('rewardPoints', e.target.value)} placeholder="20" />
          </Field>
          <Field label="स्थिति">
            <select className={selectCls} value={String(state.status)} onChange={(e) => set('status', e.target.value)}>
              <option value="active">चालू (बिक्री में दिखेगा)</option>
              <option value="inactive">बंद</option>
            </select>
          </Field>
        </div>
      </SectionCard>

      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-3 text-[15px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-3 text-[15px] font-bold text-lux-green">{message}</p> : null}

      <div className="sticky bottom-3 z-10 flex gap-3">
        <button type="button" onClick={submit} disabled={saving || uploading} className={`${goldBtn} flex-1 shadow-[0_16px_36px_-20px_rgba(24,24,27,0.6)]`}>
          {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Save className="size-5" aria-hidden="true" />}
          {saving ? 'सेव हो रहा है…' : initial?.id ? 'बदलाव सेव करें' : 'प्रोडक्ट सेव करें'}
        </button>
      </div>
    </div>
  )
}
