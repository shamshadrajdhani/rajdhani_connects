'use client'

import { useState } from 'react'
import { Check, Mic, MicOff, Volume2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { speakHindi, useHindiVoice } from '@/lib/voice/use-speech'

/**
 * Large one-tap Hindi microphone. With `review`, what was heard is read back and shown in an editable
 * box, and nothing happens until ✓ is pressed. Use it wherever the sentence changes a bill or stock.
 */
export function VoiceButton({
  onTranscript,
  label = 'बोलकर बताइए',
  hint,
  className,
  compact = false,
  review = false,
  primary = false,
  hero = false,
}: {
  onTranscript: (transcript: string) => void
  label?: string
  hint?: string
  className?: string
  compact?: boolean
  review?: boolean
  /** The page's main microphone; the shell's floating mic button presses this one. */
  primary?: boolean
  /** Large round microphone for the dedicated voice screen. */
  hero?: boolean
}) {
  const [heard, setHeard] = useState<string | null>(null)
  const { listening, interim, status, error, start, stop } = useHindiVoice({
    onFinal: (text) => {
      if (!review) return onTranscript(text)
      setHeard(text)
      speakHindi(`आपने कहा, ${text}`)
    },
  })
  const begin = () => {
    setHeard(null)
    start()
  }

  const reviewBox = heard != null ? (
    <div className="mt-1 flex w-full items-center gap-2 rounded-2xl border-2 border-lux-gold bg-lux-card p-2">
      <button type="button" onClick={() => speakHindi(heard)} aria-label="फिर सुनें" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-lux-canvas"><Volume2 className="size-6" aria-hidden="true" /></button>
      <textarea rows={2} value={heard} onChange={(e) => setHeard(e.target.value)} aria-label="आपने यह कहा, गलत हो तो ठीक करें" className="min-h-14 min-w-0 flex-1 resize-none rounded-xl bg-transparent px-1 text-[16px] font-semibold text-lux-ink outline-none focus:ring-2 focus:ring-lux-violet" />
      <button
        type="button"
        aria-label="सही है"
        disabled={!heard.trim()}
        onClick={() => {
          const text = heard.trim()
          setHeard(null)
          onTranscript(text)
        }}
        className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-lux-green text-white disabled:opacity-50"
      >
        <Check className="size-8" aria-hidden="true" />
      </button>
    </div>
  ) : null

  if (hero) {
    return (
      <div className={cn('flex flex-col items-center gap-3', className)}>
        <div className="relative flex items-center justify-center">
          {listening ? (
            <>
              <span className="absolute size-44 animate-ping rounded-full bg-lux-violet/15 [animation-duration:1.8s]" aria-hidden="true" />
              <span className="absolute size-40 rounded-full bg-lux-violet/10" aria-hidden="true" />
            </>
          ) : null}
          <button
            type="button"
            onClick={listening ? stop : begin}
            aria-pressed={listening}
            aria-label={listening ? 'सुनना बंद करें' : label}
            data-voice-primary={primary ? '' : undefined}
            className="relative flex size-32 items-center justify-center rounded-full bg-lux-violet-strong text-lux-gold-bright shadow-[0_24px_50px_-20px_rgba(28,32,84,0.85)] ring-8 ring-lux-card transition-transform active:scale-95 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-lux-violet"
          >
            {listening ? <MicOff className="size-14" aria-hidden="true" /> : <Mic className="size-14" aria-hidden="true" />}
          </button>
        </div>
        <p className="text-center text-[22px] font-extrabold text-lux-ink" aria-live="polite">
          {listening ? status || 'सुन रहे हैं…' : heard ? 'फिर से बोलिए' : label}
        </p>
        {listening && !status ? (
          <span className="flex h-6 items-end gap-1" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="rc-voice-bar w-1.5 rounded-full bg-lux-violet" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
        ) : hint ? (
          <p className="text-center text-[15px] text-lux-muted">{hint}</p>
        ) : null}
        {listening && interim ? <p className="text-center text-[17px] font-semibold text-lux-violet">{interim}</p> : null}
        {reviewBox}
        {error ? <p role="alert" className="px-2 text-center text-[14px] font-semibold text-lux-rose">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <button
        type="button"
        onClick={listening ? stop : begin}
        aria-pressed={listening}
        data-voice-primary={primary ? '' : undefined}
        className={cn(
          'group flex w-full items-center gap-3 rounded-full bg-lux-ink text-left text-white shadow-[0_18px_40px_-22px_rgba(24,24,27,0.9)] transition-transform active:scale-[0.99] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet',
          compact ? 'min-h-14 px-2.5 pr-4' : 'min-h-16 px-3 pr-5',
        )}
      >
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full bg-lux-gold-bright text-lux-ink transition-transform',
            compact ? 'size-10' : 'size-11',
            listening && 'animate-pulse ring-4 ring-lux-gold-bright/35',
          )}
          aria-hidden="true"
        >
          {listening ? <MicOff className={compact ? 'size-5' : 'size-6'} /> : <Mic className={compact ? 'size-5' : 'size-6'} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn('truncate font-bold', compact ? 'text-[15px]' : 'text-[17px]')}>{listening ? status || 'सुन रहे हैं…' : heard ? 'फिर से बोलिए' : label}</span>
          {hint && !listening ? <span className="truncate text-[12px] text-white/60">{hint}</span> : null}
          {listening && interim ? <span className="truncate text-[12px] text-lux-gold-bright">{interim}</span> : null}
        </span>
        {listening && !status ? (
          <span className="flex items-end gap-0.5 pr-1" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="rc-voice-bar w-1 rounded-full bg-lux-gold-bright" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
        ) : null}
      </button>
      {reviewBox}
      {error ? <p role="alert" className="px-2 text-[12.5px] font-semibold text-lux-rose">{error}</p> : null}
    </div>
  )
}
