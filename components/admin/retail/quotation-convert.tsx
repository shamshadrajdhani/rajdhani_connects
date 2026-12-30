'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { convertProjectAction } from '@/app/admin/(panel)/retail-actions'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/lib/retail/types'
import { inputCls, goldBtn, selectCls } from './form-ui'

export function QuotationConvert({ id, totalPaise, customerId }: { id: number; totalPaise: number; customerId: number | null }) {
  const router = useRouter()
  const [received, setReceived] = useState(customerId ? '' : String(totalPaise / 100))
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function convert() {
    if (busyRef.current) return
    const amount = Number(received)
    if (!Number.isFinite(amount) || amount < 0 || amount * 100 > totalPaise + 0.001) return setError('जमा राशि सही भरें')
    if (!customerId && Math.round(amount * 100) < totalPaise) return setError('बिना ग्राहक के पूरा पैसा जमा करना होगा')
    busyRef.current = true
    setBusy(true); setError('')
    try {
      const res = await convertProjectAction({ id, received: amount, paymentMethod: method, expectedTotalPaise: totalPaise })
      if (!res.ok) return setError(res.error)
      router.push('/admin/bills/' + res.invoiceId)
    } catch { setError('बिल की स्थिति जांचें और फिर कोशिश करें') }
    finally { busyRef.current = false; setBusy(false) }
  }
  return <section className="rounded-2xl border border-lux-line bg-lux-card p-4 print:hidden">
    <h2 className="font-extrabold text-lux-ink">कोटेशन मंज़ूर हुआ? बिल बनाएं</h2>
    <p className="mt-1 text-sm text-lux-muted">जारी कोटेशन {formatINR(totalPaise / 100)} है। भाव बदलने पर नया संशोधन बनाना होगा। बिल से पहले स्टॉक नहीं घटेगा।</p>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <label className="text-sm font-bold">जमा राशि (₹)<input className={inputCls + ' mt-1 w-full'} inputMode="decimal" value={received} onChange={e=>setReceived(e.target.value)} /></label>
      <label className="text-sm font-bold">तरीका<select className={selectCls + ' mt-1 w-full'} value={method} onChange={e=>setMethod(e.target.value as PaymentMethod)}>{(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map(m=><option value={m} key={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}</select></label>
    </div>
    {error && <p role="alert" className="mt-2 font-bold text-lux-rose">{error}</p>}
    <button type="button" disabled={busy || !totalPaise} className={goldBtn + ' mt-3 w-full'} onClick={convert}>{busy ? 'बिल बन रहा है…' : 'बिल बनाएं'}</button>
  </section>
}

