'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { getVoiceEnginePreference, prepareDeviceEngine, setVoiceEnginePreference, type VoiceEngineId } from '@/lib/voice/engine'

const OPTIONS: { id: VoiceEngineId; title: string; text: string }[] = [
  { id: 'browser', title: 'फोन की अपनी आवाज़ सेवा', text: 'जल्दी समझती है। आपकी आवाज़ Google या Apple जैसी कंपनी के पास जा सकती है।' },
  { id: 'device', title: 'सिर्फ इसी फोन में', text: 'आवाज़ फोन से बाहर नहीं जाती। पहली बार करीब 77 MB डाउनलोड होगा। धीमी है और कम सही समझती है।' },
]

export function VoiceSettings() {
  const [engine, setEngine] = useState<VoiceEngineId | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  useEffect(() => setEngine(getVoiceEnginePreference()), [])

  function choose(id: VoiceEngineId) {
    setMessage('')
    if (id === 'browser') {
      setVoiceEnginePreference(id)
      setEngine(id)
      return
    }
    setProgress(0)
    prepareDeviceEngine(setProgress)
      .then(() => {
        setVoiceEnginePreference(id)
        setEngine(id)
        setMessage('तैयार है')
      })
      .catch(() => setMessage('डाउनलोड नहीं हुआ। इंटरनेट जांचकर फिर दबाएं'))
      .finally(() => setProgress(null))
  }

  return (
    <div className="flex flex-col gap-3">
      {OPTIONS.map((option) => (
        <button key={option.id} type="button" aria-pressed={engine === option.id} disabled={progress != null} onClick={() => choose(option.id)} className="flex min-h-20 items-center gap-3 rounded-2xl border-2 border-lux-line p-4 text-left aria-pressed:border-lux-gold aria-pressed:bg-lux-gold-soft/50">
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-extrabold text-lux-ink">{option.title}</span>
            <span className="block text-[13.5px] leading-relaxed text-lux-muted">{option.text}</span>
          </span>
          {option.id === 'device' && progress != null ? <span className="flex items-center gap-2 font-bold tabular-nums"><Loader2 className="size-5 animate-spin" aria-hidden="true" />{progress}%</span> : engine === option.id ? <Check className="size-6 text-lux-gold" aria-hidden="true" /> : null}
        </button>
      ))}
      {message ? <p role="status" className="text-[14px] font-bold text-lux-ink">{message}</p> : null}
      <p className="text-[13px] text-lux-muted">माइक दबाने पर ही सुनता है। रिकॉर्डिंग कहीं सेव नहीं होती।</p>
    </div>
  )
}
