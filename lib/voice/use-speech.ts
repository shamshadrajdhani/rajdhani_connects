'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

interface RecognitionResultLike {
  isFinal: boolean
  0: { transcript: string }
}

interface RecognitionEventLike {
  resultIndex: number
  results: ArrayLike<RecognitionResultLike>
}

interface RecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: RecognitionEventLike) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionCtor = new () => RecognitionLike

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': 'माइक की अनुमति नहीं मिली — ब्राउज़र में माइक चालू करें',
  'service-not-allowed': 'माइक की अनुमति नहीं मिली — ब्राउज़र में माइक चालू करें',
  'no-speech': 'आवाज़ नहीं आई — फिर माइक दबाकर बोलिए',
  'audio-capture': 'माइक नहीं मिला — फोन में माइक जांचें',
  network: 'इंटरनेट बंद है — आवाज़ पहचान नहीं हो सकी',
  aborted: '',
}

/**
 * One-shot Hindi speech recognition (hi-IN) using the browser's SpeechRecognition.
 * It never records in the background and keeps no audio: recording stops on its own after one phrase.
 * Note: browser speech recognition may send audio to the browser/OS speech provider for processing.
 */
export function useHindiVoice(options: { onFinal: (transcript: string) => void; onInterim?: (transcript: string) => void }) {
  const { onFinal, onInterim } = options
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [supported, setSupported] = useState(false)
  const recognitionRef = useRef<RecognitionLike | null>(null)
  const finalRef = useRef(onFinal)
  const interimRef = useRef(onInterim)
  finalRef.current = onFinal
  interimRef.current = onInterim

  useEffect(() => {
    setSupported(Boolean(recognitionCtor()))
    return () => {
      recognitionRef.current?.abort()
      recognitionRef.current = null
    }
  }, [])

  const stop = useCallback(() => {
    recognitionRef.current?.stop()
  }, [])

  const start = useCallback(() => {
    const Ctor = recognitionCtor()
    if (!Ctor) {
      setError('इस ब्राउज़र में आवाज़ पहचान उपलब्ध नहीं है — बटन दबाकर काम करें')
      return
    }
    if (recognitionRef.current) recognitionRef.current.abort()
    const recognition = new Ctor()
    recognition.lang = 'hi-IN'
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) finalText += text
        else interimText += text
      }
      if (interimText) {
        setInterim(interimText)
        interimRef.current?.(interimText)
      }
      if (finalText.trim()) {
        setInterim('')
        finalRef.current(finalText.trim())
      }
    }
    recognition.onerror = (event) => {
      const message = ERROR_TEXT[event.error ?? ''] ?? 'आवाज़ नहीं पहचानी गई — फिर कोशिश करें'
      if (message) setError(message)
    }
    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
    }
    recognitionRef.current = recognition
    setError(null)
    setInterim('')
    try {
      recognition.start()
      setListening(true)
    } catch {
      setError('माइक शुरू नहीं हो सका — फिर दबाइए')
      setListening(false)
    }
  }, [])

  return { listening, interim, error, supported, start, stop, clearError: () => setError(null) }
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
