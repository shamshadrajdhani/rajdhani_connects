'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import { saveProductImagesAction, uploadRetailImageAction } from '@/app/admin/(panel)/retail-actions'
import { BottomSheet } from './bottom-sheet'

export function ProductPhotos({ productId, name, mainUrl, urls: initial }: { productId: number; name: string; mainUrl: string | null; urls: string[] }) {
  const router = useRouter()
  const [urls, setUrls] = useState(initial)
  const [shown, setShown] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, start] = useTransition()

  const store = async (next: string[]) => {
    const result = await saveProductImagesAction({ productId, urls: next })
    if (!result.ok) return setError(result.error)
    setUrls(next)
    router.refresh()
  }
  const add = (files: FileList | null) => {
    const picked = [...(files ?? [])].slice(0, 8 - urls.length)
    if (picked.length === 0) return
    setError(null)
    start(async () => {
      try {
        const added: string[] = []
        for (const file of picked) {
          const form = new FormData()
          form.set('file', file)
          const result = await uploadRetailImageAction(form)
          if (!result.ok) {
            setError(result.error)
            break
          }
          added.push(result.url)
        }
        if (added.length > 0) await store([...urls, ...added])
      } catch {
        setError('फोटो नहीं चढ़ी। इंटरनेट जांचकर फिर कोशिश करें')
      }
    })
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {[...(mainUrl ? [mainUrl] : []), ...urls.filter((u) => u !== mainUrl)].map((url, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <button key={url} type="button" onClick={() => setShown(url)} aria-label={`फोटो ${i + 1} बड़ी करें`} className="aspect-square overflow-hidden rounded-2xl"><img src={url} alt="" loading="lazy" className="size-full object-cover" /></button>
        ))}
        {urls.length < 8 ? (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-lux-gold/60 bg-lux-gold-soft/40 text-[13px] font-bold text-lux-ink focus-within:ring-4 focus-within:ring-lux-violet">
            {saving ? <Loader2 className="size-7 animate-spin" aria-hidden="true" /> : <Camera className="size-7" aria-hidden="true" />} फोटो जोड़ें
            <input type="file" accept="image/*" multiple disabled={saving} className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
          </label>
        ) : null}
      </div>
      {error ? <p role="alert" className="mt-3 rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
      <BottomSheet open={shown != null} title={name} onClose={() => setShown(null)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown ? <img src={shown} alt={name} className="max-h-[65dvh] w-full rounded-2xl object-contain" /> : null}
        {shown && shown !== mainUrl ? (
          <button type="button" disabled={saving} onClick={() => { const next = urls.filter((u) => u !== shown); setShown(null); start(() => store(next)) }} className="mt-4 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-lux-rose-soft font-bold text-lux-rose"><Trash2 className="size-5" aria-hidden="true" /> फोटो हटाएं</button>
        ) : null}
      </BottomSheet>
    </>
  )
}
