'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2 } from 'lucide-react'
import { recordPaymentAction } from '@/app/admin/(panel)/retail-actions'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/lib/retail/types'
import { goldBtn, inputCls, selectCls } from './form-ui'

export function PaymentForm({
  customerId,
  invoices,
  advancePaise = 0,
}: {
  customerId: number
  advancePaise?: number
  invoices: { id: number; invoiceNumber: string; balanceAmount: number }[]
}) {
  const router = useRouter()
  const [kind, setKind] = useState<'payment' | 'deposit' | 'apply'>(invoices.length ? 'payment' : 'deposit')
  const [amount, setAmount] = useState('')
  const [invoiceId, setInvoiceId] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, start] = useTransition()
  const key = useRef('')
  const outstanding = invoices.reduce((sum, inv) => sum + inv.balanceAmount, 0)

  const total = kind === 'apply' ? Math.min(outstanding, advancePaise / 100) : outstanding

  function submit() {
    setError(null)
    setMessage(null)
    if (!amount || Number(amount) <= 0) {
      setError('राशि लिखें')
      return
    }
    // The key is kept until the payment is recorded, so a retry after a lost connection posts once.
    key.current ||= crypto.randomUUID()
    start(async () => {
      const result = await recordPaymentAction({ customerId, invoiceId: kind === 'deposit' ? null : invoiceId || null, kind, amount, method, note, idempotencyKey: key.current }).catch(() => ({ ok: false as const, error: 'इंटरनेट नहीं है। फिर दबाएं, पैसा दो बार नहीं चढ़ेगा' }))
      if (!result.ok) {
        setError(result.error)
        return
      }
      key.current = ''
      setMessage(`${formatINR(Number(result.appliedPaise) / 100)} ${kind === 'apply' ? 'बिल में लग गए' : 'जमा दर्ज हो गया'}`)
      setAmount('')
      setNote('')
      router.refresh()
    })
  }


  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {([['payment', 'बकाया लें'], ['deposit', 'अग्रिम जमा'], ['apply', 'अग्रिम बिल में लगाएँ']] as const).map(([value, label]) => (
          <button key={value} type="button" disabled={saving || (value !== 'deposit' && outstanding <= 0) || (value === 'apply' && advancePaise <= 0)} onClick={() => { setKind(value); setAmount(''); setInvoiceId(''); setError(null); setMessage(null) }} aria-pressed={kind === value} className={'min-h-12 rounded-2xl border px-3 font-bold disabled:opacity-40 ' + (kind === value ? 'bg-lux-ink text-white' : 'border-lux-line text-lux-ink')}>{label}</button>
        ))}
      </div>
      <p className="text-[15px] font-bold text-lux-green">अग्रिम बाकी: {formatINR(advancePaise / 100)}</p>
      <p className="text-[14px] font-semibold text-lux-muted">कुल बकाया: <span className="text-[18px] font-extrabold text-lux-rose">{formatINR(outstanding)}</span></p>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-bold text-lux-ink">{kind === 'apply' ? 'कितने पैसे बिल में लगाएँ (₹)' : 'कितने पैसे मिले (₹)'}</span>
          <input className={inputCls + ' h-16 text-[24px] font-extrabold tabular-nums'} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </label>
        {kind !== 'deposit' && <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-bold text-lux-ink">किस बिल में?</span>
          <select className={selectCls + ' h-16'} value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
            <option value="">पुराने बिल से पहले</option>
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>{inv.invoiceNumber} — बाकी {formatINR(inv.balanceAmount)}</option>
            ))}
          </select>
        </label>}
      </div>
      <div className="flex flex-wrap gap-2">
        {[500, 1000, 2000, 5000].map((n) => (
          <button key={n} type="button" onClick={() => setAmount(String((Number(amount) || 0) + n))} className="min-h-11 rounded-2xl border border-lux-line bg-lux-card px-4 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft">+₹{n}</button>
        ))}
        {kind !== 'deposit' && <button type="button" onClick={() => setAmount(String(total))} className="min-h-11 rounded-2xl bg-lux-green-soft px-4 text-[14px] font-bold text-lux-green">{kind === 'apply' ? 'जितना लग सकता है' : 'पूरा बाकी'}</button>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {kind !== 'apply' && <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-bold text-lux-ink">कैसे मिले?</span>
          <select className={selectCls} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
              <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
            ))}
          </select>
        </label>}
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-bold text-lux-ink">नोट</span>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="वैकल्पिक" />
        </label>
      </div>
      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{message}</p> : null}
      <button type="button" onClick={submit} disabled={saving || (kind !== 'deposit' && total <= 0)} className={goldBtn + ' self-start'}>
        {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Check className="size-5" aria-hidden="true" />}
        {saving ? 'दर्ज हो रहा है…' : kind === 'apply' ? 'बिल में लगाएँ' : 'पैसे जमा करें'}
      </button>
    </div>
  )
}
