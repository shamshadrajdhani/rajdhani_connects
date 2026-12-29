'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { activeVoiceEngine, type VoiceSession } from './engine'

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': 'माइक की अनुमति नहीं मिली — ब्राउज़र में माइक चालू करें',
  'service-not-allowed': 'माइक की अनुमति नहीं मिली — ब्राउज़र में माइक चालू करें',
  'no-speech': 'आवाज़ नहीं आई — फिर माइक दबाकर बोलिए',
  'audio-capture': 'माइक नहीं मिला — फोन में माइक जांचें',
  network: 'इंटरनेट बंद है — आवाज़ पहचान नहीं हो सकी',
  engine: 'आवाज़ समझने वाला सामान नहीं चला — फिर कोशिश करें या बटन दबाएं',
  aborted: '',
}

/**
 * One-shot Hindi speech recognition through whichever engine is chosen (see engine.ts). The microphone
 * opens only on a tap, closes after one phrase, and no recording is kept.
 */
export function useHindiVoice(options: { onFinal: (transcript: string) => void }) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const sessionRef = useRef<VoiceSession | null>(null)
  const finalRef = useRef(options.onFinal)
  finalRef.current = options.onFinal

  useEffect(() => () => sessionRef.current?.abort(), [])

  const stop = useCallback(() => sessionRef.current?.stop(), [])

  const start = useCallback(() => {
    sessionRef.current?.abort()
    sessionRef.current = null
    setError(null)
    setInterim('')
    setStatus('')
    const engine = activeVoiceEngine()
    if (!engine) {
      setError('इस ब्राउज़र में आवाज़ पहचान उपलब्ध नहीं है — बटन दबाकर काम करें')
      return
    }
    stopSpeaking()
    try {
      sessionRef.current = engine.start({
        onInterim: setInterim,
        onStatus: setStatus,
        onFinal: (text) => {
          setInterim('')
          finalRef.current(text)
        },
        onError: (code) => {
          const message = ERROR_TEXT[code] ?? 'आवाज़ नहीं पहचानी गई — फिर कोशिश करें'
          if (message) setError(message)
        },
        onEnd: () => {
          setListening(false)
          setStatus('')
          sessionRef.current = null
        },
      })
      setListening(true)
    } catch {
      setError('माइक शुरू नहीं हो सका — फिर दबाइए')
      setListening(false)
    }
  }, [])

  return { listening, interim, status, error, start, stop }
}

/** Speaks a short Hindi sentence. Silently does nothing where the device has no speech voices. */
export function speakHindi(text: string, options: { rate?: number } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'hi-IN'
    utterance.rate = options.rate ?? 0.95
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith('hi'))
    if (voice) utterance.voice = voice
    synth.speak(utterance)
  } catch {
    // Speech is an enhancement only; the visual result remains the source of truth.
  }
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}
