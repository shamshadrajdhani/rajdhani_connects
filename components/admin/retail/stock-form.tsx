'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, PackagePlus, Save } from 'lucide-react'
import { adjustStockAction } from '@/app/admin/(panel)/retail-actions'
import { UNIT_LABELS, type PricingUnit } from '@/lib/retail/types'
import { Field, goldBtn, inputCls, selectCls } from './form-ui'

const QUICK = [1, 5, 10, 50, 100]

export function StockForm({
  productId,
  variantId = null,
  currentStock,
  unitOptions,
  title = 'स्टॉक जोड़ें',
  compact = false,
}: {
  productId: number
  variantId?: number | null
  currentStock: number
  unitOptions: PricingUnit[]
  title?: string
  compact?: boolean
}) {
  const router = useRouter()
  const [mode, setMode] = useState<'add' | 'remove' | 'set'>('add')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState<PricingUnit>(unitOptions[0] ?? 'piece')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, start] = useTransition()
  const key = useRef('')

  function submit() {
    setError(null)
    setMessage(null)
    if (!quantity.trim() || !Number.isFinite(Number(quantity)) || Number(quantity) < 0 || (mode !== 'set' && Number(quantity) === 0)) {
      setError('पहले मात्रा लिखें')
      return
    }
    key.current ||= crypto.randomUUID()
    start(async () => {
      const result = await adjustStockAction({ productId, variantId, quantity, unit, mode, note, idempotencyKey: key.current }).catch(() => ({ ok: false as const, error: 'इंटरनेट नहीं है। फिर दबाएं, स्टॉक दो बार नहीं बदलेगा' }))
      if (!result.ok) {
        setError(result.error)
        return
      }
      key.current = ''
      setMessage(`स्टॉक अपडेट हो गया — अब ${result.newStock} ${UNIT_LABELS[activeUnit].hi}`)
      setQuantity('')
      setNote('')
      router.refresh()
    })
  }

  const activeUnit = unitOptions[0] ?? unit

  return (
    <div className="flex flex-col gap-3">
      {!compact ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] font-extrabold text-lux-ink">{title}</p>
          <p className="text-[13px] font-semibold text-lux-muted">
            अभी: <span className="font-extrabold tabular-nums text-lux-ink">{currentStock}</span> {UNIT_LABELS[activeUnit].hi}
          </p>
        </div>
      ) : null}
      <div className="flex gap-1.5 rounded-2xl bg-lux-canvas p-1.5" role="group" aria-label="स्टॉक बदलने का तरीका">
        {([
          ['add', 'जोड़ें'],
          ['remove', 'घटाएं'],
          ['set', 'ठीक करें'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={
              mode === value
                ? 'min-h-11 flex-1 rounded-xl bg-lux-ink px-3 text-[14px] font-bold text-white'
                : 'min-h-11 flex-1 rounded-xl px-3 text-[14px] font-bold text-lux-muted hover:text-lux-ink'
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
        <Field label={mode === 'set' ? 'नया स्टॉक' : 'कितना?'}>
          <input
            className={inputCls + ' h-16 text-[24px] font-extrabold tabular-nums'}
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="0"
            aria-label="मात्रा"
          />
        </Field>
        {unitOptions.length > 1 ? (
          <Field label="इकाई">
            <select className={selectCls + ' h-16'} value={unit} onChange={(e) => setUnit(e.target.value as PricingUnit)}>
              {unitOptions.map((u) => (
                <option key={u} value={u}>{UNIT_LABELS[u].hi}</option>
              ))}
            </select>
          </Field>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {QUICK.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setQuantity(String(n))}
            className="min-h-11 min-w-14 rounded-2xl border border-lux-line bg-lux-card px-4 text-[16px] font-extrabold tabular-nums text-lux-ink hover:bg-lux-gold-soft"
          >
            {n}
          </button>
        ))}
      </div>
      <Field label="नोट (वैकल्पिक)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="जैसे: नई खेप आई" />
      </Field>
      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{message}</p> : null}
      <button type="button" onClick={submit} disabled={saving} className={goldBtn}>
        {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : mode === 'add' ? <PackagePlus className="size-5" aria-hidden="true" /> : <Save className="size-5" aria-hidden="true" />}
        {saving ? 'सेव हो रहा है…' : mode === 'add' ? 'स्टॉक जोड़ें' : mode === 'remove' ? 'स्टॉक घटाएं' : 'स्टॉक ठीक करें'}
      </button>
    </div>
  )
}
