'use client'

import { Mic, MicOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useHindiVoice } from '@/lib/voice/use-speech'

/**
 * Large one-tap Hindi microphone. Big enough to hit without reading (min 64 px tall), speaks
 * nothing on its own — the caller decides what to answer aloud.
 */
export function VoiceButton({
  onTranscript,
  label = 'बोलकर बताइए',
  hint,
  className,
  compact = false,
}: {
  onTranscript: (transcript: string) => void
  label?: string
  hint?: string
  className?: string
  compact?: boolean
}) {
  const { listening, interim, error, start, stop } = useHindiVoice({ onFinal: onTranscript })

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <button
        type="button"
        onClick={listening ? stop : start}
        aria-pressed={listening}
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
          <span className={cn('truncate font-bold', compact ? 'text-[15px]' : 'text-[17px]')}>{listening ? 'सुन रहे हैं…' : label}</span>
          {hint && !listening ? <span className="truncate text-[12px] text-white/60">{hint}</span> : null}
          {listening && interim ? <span className="truncate text-[12px] text-lux-gold-bright">{interim}</span> : null}
        </span>
        {listening ? (
          <span className="flex items-end gap-0.5 pr-1" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="rc-voice-bar w-1 rounded-full bg-lux-gold-bright" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
        ) : null}
      </button>
      {error ? <p role="alert" className="px-2 text-[12.5px] font-semibold text-lux-rose">{error}</p> : null}
    </div>
  )
}
