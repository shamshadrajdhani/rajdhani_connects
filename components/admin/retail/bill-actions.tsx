'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, MessageCircle, Printer, XCircle } from 'lucide-react'
import { cancelInvoiceAction } from '@/app/admin/(panel)/retail-actions'
import { dangerBtn, inputCls, primaryBtn, secondaryBtn } from './form-ui'
import { printAs, whatsappLink } from './print-actions'
import { ReturnForm, type ReturnableItem } from './return-form'

export function BillActions({
  invoiceId,
  invoiceNumber,
  status,
  shareText,
  whatsappPhone,
  returnable,
}: {
  returnable: ReturnableItem[]
  invoiceId: number
  invoiceNumber: string
  status: 'final' | 'cancelled'
  shareText: string
  whatsappPhone: string | null
}) {
  const router = useRouter()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, start] = useTransition()

  const waHref = whatsappLink(whatsappPhone, shareText)

  function cancelInvoice() {
    setError(null)
    start(async () => {
      const result = await cancelInvoiceAction({ id: invoiceId, reason })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setCancelling(false)
      setReason('')
      setMessage(`बिल ${invoiceNumber} रद्द हो गया — स्टॉक वापस जुड़ गया`)
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-3 print:hidden">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => printAs('a4')} className={primaryBtn + ' flex-1 sm:flex-none'}>
          <Printer className="size-5" aria-hidden="true" /> प्रिंट / PDF
        </button>
        <button type="button" onClick={() => printAs('thermal')} className={secondaryBtn + ' flex-1 sm:flex-none'}>
          <Printer className="size-5" aria-hidden="true" /> छोटी रसीद
        </button>
        <a href={waHref} target="_blank" rel="noopener noreferrer" className={secondaryBtn + ' flex-1 sm:flex-none'}>
          <MessageCircle className="size-5" aria-hidden="true" /> WhatsApp पर भेजें
        </a>
        {status === 'final' && returnable.length > 0 ? <ReturnForm invoiceId={invoiceId} items={returnable} /> : null}
        {status === 'final' ? (
          <button type="button" onClick={() => setCancelling((v) => !v)} className={dangerBtn}>
            <XCircle className="size-5" aria-hidden="true" /> बिल रद्द करें
          </button>
        ) : null}
      </div>
      <p className="text-[12px] leading-relaxed text-lux-muted">WhatsApp खुलने पर भेजने का बटन आप खुद दबाएं — बिल अपने आप नहीं भेजा जाता। PDF के लिए प्रिंट में “Save as PDF” चुनें।</p>

      {cancelling ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-lux-rose/30 bg-lux-rose-soft/50 p-4">
          <p className="text-[15px] font-extrabold text-lux-ink">पक्का रद्द करना है? स्टॉक वापस जुड़ेगा और जमा पैसा हिसाब से घटेगा।</p>
          <label className="flex flex-col gap-1.5">
            <span className="text-[14px] font-bold text-lux-ink">रद्द करने की वजह</span>
            <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="जैसे: ग्राहक ने सामान वापस किया" />
          </label>
          {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-3 py-2 text-[14px] font-bold text-lux-rose">{error}</p> : null}
          <div className="flex gap-2">
            <button type="button" onClick={cancelInvoice} disabled={saving} className={dangerBtn + ' flex-1 bg-lux-rose text-white hover:bg-lux-rose/90'}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <XCircle className="size-4" aria-hidden="true" />}
              {saving ? 'रद्द हो रहा है…' : 'हाँ, रद्द करें'}
            </button>
            <button type="button" onClick={() => setCancelling(false)} className={secondaryBtn}>वापस</button>
          </div>
        </div>
      ) : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{message}</p> : null}
    </div>
  )
}
