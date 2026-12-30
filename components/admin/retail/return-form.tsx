'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Minus, Plus, Undo2 } from 'lucide-react'
import { returnInvoiceItemsAction } from '@/app/admin/(panel)/retail-actions'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/lib/retail/types'
import { speakHindi } from '@/lib/voice/use-speech'
import { BottomSheet } from './bottom-sheet'
import { NumberPad } from './number-pad'
import { primaryBtn, secondaryBtn } from './form-ui'

export interface ReturnableItem { id: number; name: string; unit: string; left: number }

const REASONS = ['ग्राहक को ज़रूरत नहीं', 'सामान टूटा था', 'गलत सामान गया']

export function ReturnForm({ invoiceId, items }: { invoiceId: number; items: ReturnableItem[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [quantities, setQuantities] = useState<Record<number, string>>({})
  const [damaged, setDamaged] = useState<Record<number, boolean>>({})
  const [active, setActive] = useState<number | null>(null)
  const [reason, setReason] = useState(REASONS[0])
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [saving, start] = useTransition()
  const key = useRef('')
  useEffect(() => { if (open) key.current = crypto.randomUUID() }, [open])

  const chosen = items.map((item) => ({ ...item, quantity: Number(quantities[item.id]) || 0 })).filter((item) => item.quantity > 0)
  const tooMany = chosen.some((item) => item.quantity > item.left)
  const damageNotMarked = reason === REASONS[1] && !chosen.some((i) => damaged[i.id])
  const change = (item: ReturnableItem, value: number) => setQuantities((prev) => ({ ...prev, [item.id]: String(Math.max(0, Math.min(item.left, Math.round(value * 1000) / 1000))) }))

  function submit() {
    setError(null)
    start(async () => {
      try {
        const result = await returnInvoiceItemsAction({ invoiceId, idempotencyKey: key.current, items: chosen.map((i) => ({ itemId: i.id, quantity: i.quantity, damaged: Boolean(damaged[i.id]) })), reason, refundMethod: method })
        if (!result.ok) return setError(result.error)
        const refund = Number(result.refundPaise)
        const text = refund > 0 ? `ग्राहक को ${formatINR(refund / 100)} वापस दें` : `${formatINR(Number(result.creditPaise) / 100)} बाकी में से घट गए`
        setDone(`${result.creditNoteNumber}: ${text}`)
        speakHindi(text)
        setOpen(false)
        setQuantities({})
        setDamaged({})
        router.refresh()
      } catch {
        setError('इंटरनेट नहीं है। फिर दबाएं, वापसी दो बार नहीं होगी')
      }
    })
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={secondaryBtn}><Undo2 className="size-5" aria-hidden="true" /> सामान वापस लें</button>
      {done ? <p role="status" className="w-full rounded-2xl bg-lux-green-soft px-4 py-3 text-[15px] font-bold text-lux-green">{done}</p> : null}
      <BottomSheet
        open={open}
        title="क्या वापस आया?"
        onClose={() => setOpen(false)}
        footer={
          <>
            {damageNotMarked ? <p role="alert" className="mb-2 text-sm font-bold text-lux-rose">जिस सामान में नुकसान है, उसे खराब माल के रूप में चुनें।</p> : null}
            {error ? <p role="alert" className="mb-3 rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
            <button type="button" onClick={submit} disabled={saving || chosen.length === 0 || tooMany || damageNotMarked} className={`${primaryBtn} w-full`}>
              {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Undo2 className="size-5" aria-hidden="true" />}
              {chosen.length > 0 ? `${chosen.map((i) => `${i.quantity} ${i.unit}`).join(', ')} वापस लें` : 'सामान चुनें'}
            </button>
          </>
        }
      >
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-2xl border border-lux-line p-3">
              <p className="text-[16px] font-extrabold">{item.name}</p>
              <p className="text-[13px] text-lux-muted">बिल में {item.left} {item.unit}</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" aria-label="कम करें" onClick={() => change(item, (Number(quantities[item.id]) || 0) - 1)} className="inline-flex size-14 items-center justify-center rounded-2xl border border-lux-line"><Minus className="size-6" aria-hidden="true" /></button>
                <button type="button" onClick={() => setActive(active === item.id ? null : item.id)} aria-label="नंबर से भरें" className="h-14 min-w-0 flex-1 rounded-2xl border border-lux-line text-[22px] font-extrabold tabular-nums">{quantities[item.id] || '0'}</button>
                <button type="button" aria-label="बढ़ाएं" onClick={() => change(item, (Number(quantities[item.id]) || 0) + 1)} className="inline-flex size-14 items-center justify-center rounded-2xl border border-lux-line"><Plus className="size-6" aria-hidden="true" /></button>
                <button type="button" onClick={() => change(item, item.left)} className="h-14 rounded-2xl bg-lux-gold-soft px-4 text-[15px] font-bold">सब</button>
              </div>
              {active === item.id ? <div className="mt-2"><NumberPad value={quantities[item.id] ?? ''} onChange={(v) => setQuantities((prev) => ({ ...prev, [item.id]: v }))} /></div> : null}
              {Number(quantities[item.id]) > 0 ? (
                <label className="mt-3 flex min-h-12 items-start gap-3 rounded-xl bg-lux-canvas p-3 text-sm">
                  <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-lux-rose" disabled={saving} checked={Boolean(damaged[item.id])} onChange={(e)=>setDamaged((prev)=>({...prev,[item.id]:e.target.checked}))} />
                  <span><strong className="block text-lux-ink">टूटा / खराब माल</strong><span className="text-xs text-lux-muted">चुनने पर यह मात्रा बेचने वाले स्टॉक में नहीं लौटेगी।</span></span>
                </label>
              ) : null}
              {Number(quantities[item.id]) > item.left ? <p role="alert" className="mt-2 text-[13px] font-bold text-lux-rose">बिल में इतना नहीं था</p> : null}
            </li>
          ))}
        </ul>
        <p className="mb-2 mt-5 text-[15px] font-extrabold">क्यों वापस आया?</p>
        <div className="flex flex-wrap gap-2">
          {REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`min-h-12 rounded-full px-5 text-[14.5px] font-bold ${reason === r ? 'bg-lux-ink text-white' : 'border border-lux-line'}`}>{r}</button>)}
        </div>
        <p className="mb-2 mt-5 text-[15px] font-extrabold">पैसे लौटाने पड़े तो कैसे?</p>
        <div className="flex flex-wrap gap-2">
          {(['cash', 'upi', 'bank'] as const).map((m) => <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={`min-h-12 rounded-full px-5 text-[14.5px] font-bold ${method === m ? 'bg-lux-ink text-white' : 'border border-lux-line'}`}>{PAYMENT_METHOD_LABELS[m]}</button>)}
        </div>
      </BottomSheet>
    </>
  )
}

