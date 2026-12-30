'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ImagePlus, Loader2, Plus, Save } from 'lucide-react'
import { saveCategoryAction, uploadRetailImageAction } from '@/app/admin/(panel)/retail-actions'
import type { CategoryCard } from '@/lib/retail/types'
import { Field, goldBtn, inputCls, selectCls } from './form-ui'

type CategoryState = { slug: string; name: string; hindiName: string; imageUrl: string; displayOrder: string; status: 'active' | 'inactive' }

function CategoryEditor({ category }: { category: CategoryCard | null }) {
  const router = useRouter()
  const [state, setState] = useState<CategoryState>({
    slug: category?.slug ?? '',
    name: category?.name ?? '',
    hindiName: category?.hindiName ?? '',
    imageUrl: category?.imageUrl ?? '',
    displayOrder: String(category?.displayOrder ?? 0),
    status: category?.status ?? 'active',
  })
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, start] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (key: keyof CategoryState, value: string) => setState((prev) => ({ ...prev, [key]: value }))

  async function upload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const form = new FormData()
      form.set('file', file)
      const result = await uploadRetailImageAction(form)
      if (result.ok) set('imageUrl', result.url)
      else setError(result.error)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function save() {
    setError(null)
    setMessage(null)
    start(async () => {
      const payload: Record<string, unknown> = { ...state }
      if (category?.id) payload.id = category.id
      const result = await saveCategoryAction(payload)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('सेव हो गया')
      if (!category) setState({ slug: '', name: '', hindiName: '', imageUrl: '', displayOrder: '0', status: 'active' })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="हिंदी नाम">
          <input className={inputCls} value={state.hindiName} onChange={(e) => set('hindiName', e.target.value)} placeholder="जैसे: फ्लोर टाइल" />
        </Field>
        <Field label="English नाम">
          <input className={inputCls} value={state.name} onChange={(e) => set('name', e.target.value)} placeholder="Floor Tiles" />
        </Field>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-2xl border border-lux-line bg-lux-canvas sm:w-40">
          {state.imageUrl ? <img src={state.imageUrl} alt="" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-lux-muted"><ImagePlus className="size-7" aria-hidden="true" /></span>}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-lux-line bg-lux-card px-4 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft">
            {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />}
            {state.imageUrl ? 'तस्वीर बदलें' : 'श्रेणी की तस्वीर चुनें'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <Field label="क्रम">
              <input className={inputCls} inputMode="numeric" value={state.displayOrder} onChange={(e) => set('displayOrder', e.target.value)} />
            </Field>
            <Field label="स्थिति">
              <select className={selectCls} value={state.status} onChange={(e) => set('status', e.target.value)}>
                <option value="active">चालू</option>
                <option value="inactive">बंद</option>
              </select>
            </Field>
          </div>
        </div>
      </div>
      <details className="rounded-xl border border-lux-line p-3"><summary className="font-bold">श्रेणी कोड (वैकल्पिक)</summary><Field label="कोड (a-z, 0-9, -)"><input className={inputCls} value={state.slug} onChange={e=>set('slug',e.target.value)} placeholder="floor-tiles" /></Field></details>
      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{message}</p> : null}
      <button type="button" onClick={save} disabled={saving} className={goldBtn + ' self-start'}>
        {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Save className="size-5" aria-hidden="true" />}
        {saving ? 'सेव हो रहा है…' : category ? 'श्रेणी अपडेट करें' : 'श्रेणी जोड़ें'}
      </button>
    </div>
  )
}

export function CategoryManager({ categories }: { categories: CategoryCard[] }) {
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[28px] border border-dashed border-lux-gold/60 bg-lux-gold-soft/40 p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 text-[18px] font-extrabold text-lux-ink">
          <Plus className="size-5 text-lux-gold" aria-hidden="true" /> नई श्रेणी बनाएं
        </h2>
        <CategoryEditor category={null} />
      </section>
      <div className="flex flex-col gap-3">
        {categories.map((category) => (
          <details key={category.id} className="group rounded-[24px] border border-lux-line bg-lux-card">
            <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4">
              <span className="size-12 shrink-0 overflow-hidden rounded-xl bg-lux-canvas">
                {category.imageUrl ? <img src={category.imageUrl} alt="" className="size-full object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-extrabold text-lux-ink">{category.hindiName || category.name}</span>
                <span className="block truncate text-[12.5px] text-lux-muted">{category.name} · {category.productCount} प्रोडक्ट · {category.status === 'active' ? 'चालू' : 'बंद'}</span>
              </span>
              <ChevronDown className="size-5 text-lux-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-lux-line p-4">
              <CategoryEditor category={category} />
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}
