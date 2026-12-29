'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save, UserPlus } from 'lucide-react'
import { saveCustomerAction } from '@/app/admin/(panel)/retail-actions'
import type { CustomerRecord } from '@/lib/retail/types'
import { goldBtn, inputCls } from './form-ui'
import { VoiceButton } from './voice-button'

export function CustomerForm({ initial }: { initial?: Pick<CustomerRecord, 'id' | 'name' | 'mobile' | 'address' | 'notes'> | null }) {
  const router = useRouter()
  const [name, setName] = useState(initial?.name ?? '')
  const [mobile, setMobile] = useState(initial?.mobile ?? '')
  const [address, setAddress] = useState(initial?.address ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, start] = useTransition()

  function submit() {
    setError(null)
    setMessage(null)
    start(async () => {
      const result = await saveCustomerAction({ id: initial?.id, name, mobile, address, notes })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(initial?.id ? 'ग्राहक की जानकारी अपडेट हो गई' : 'नया ग्राहक जुड़ गया')
      if (!initial?.id) {
        router.push(`/admin/customers/${result.id}`)
      } else {
        router.refresh()
      }
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <VoiceButton
        compact
        label="नाम और मोबाइल बोलिए"
        onTranscript={(text) => {
          // A phone number is often heard in groups, such as "98765 43210".
          const digits = text.replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d))).replace(/(\d)[\s-]+(?=\d)/g, '$1').match(/\d{10}/)?.[0]
          if (digits) setMobile(digits)
          const spoken = text.replace(/[\d०-९][\d०-९\s-]*/g, ' ').replace(/(^|\s)(मोबाइल|नंबर|नाम|है|का|और)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()
          if (spoken) setName(spoken)
        }}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-bold text-lux-ink">ग्राहक का नाम</span>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="जैसे: रमेश कुमार" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-bold text-lux-ink">मोबाइल नंबर</span>
          <input className={inputCls} inputMode="numeric" value={mobile ?? ''} onChange={(e) => setMobile(e.target.value)} placeholder="10 अंक" />
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-[14px] font-bold text-lux-ink">पता</span>
          <input className={inputCls} value={address ?? ''} onChange={(e) => setAddress(e.target.value)} placeholder="मोहल्ला, गाँव / शहर" />
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-[14px] font-bold text-lux-ink">नोट (वैकल्पिक)</span>
          <input className={inputCls} value={notes ?? ''} onChange={(e) => setNotes(e.target.value)} placeholder="जैसे: नया मकान बना रहे हैं" />
        </label>
      </div>
      {error ? <p role="alert" className="rounded-2xl bg-lux-rose-soft px-4 py-2.5 text-[14px] font-bold text-lux-rose">{error}</p> : null}
      {message ? <p role="status" className="rounded-2xl bg-lux-green-soft px-4 py-2.5 text-[14px] font-bold text-lux-green">{message}</p> : null}
      <button type="button" onClick={submit} disabled={saving} className={goldBtn + ' self-start'}>
        {saving ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : initial?.id ? <Save className="size-5" aria-hidden="true" /> : <UserPlus className="size-5" aria-hidden="true" />}
        {saving ? 'सेव हो रहा है…' : initial?.id ? 'बदलाव सेव करें' : 'ग्राहक जोड़ें'}
      </button>
    </div>
  )
}
