'use client'

import { useState } from 'react'
import { Volume2 } from 'lucide-react'
import { speakHindi, stopSpeaking } from '@/lib/voice/use-speech'
import { secondaryBtn } from './form-ui'

/** Reads a ready-made Hindi report sentence aloud. */
export function SpeakReport({ text, label = 'रिपोर्ट सुनाओ' }: { text: string; label?: string }) {
  const [speaking, setSpeaking] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        if (speaking) {
          stopSpeaking()
          setSpeaking(false)
          return
        }
        speakHindi(text)
        setSpeaking(true)
        window.setTimeout(() => setSpeaking(false), Math.min(20_000, 2500 + text.length * 85))
      }}
      className={secondaryBtn}
    >
      <Volume2 className="size-5" aria-hidden="true" /> {speaking ? 'रुकिए…' : label}
    </button>
  )
}

export function ListenButton({ text }: { text: string }) {
  return (
    <button type="button" onClick={() => speakHindi(text)} aria-label="सुनें" className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-lux-gold-soft text-lux-ink">
      <Volume2 className="size-6" aria-hidden="true" />
    </button>
  )
}
