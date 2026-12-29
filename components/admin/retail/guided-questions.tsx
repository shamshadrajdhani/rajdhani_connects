'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Volume2, X } from 'lucide-react'
import { guidedQuestions, type Diagram } from '@/lib/retail/questions'
import type { SpaceInput } from '@/lib/retail/estimate'
import { parseSpokenNumber } from '@/lib/voice/numbers'
import { normalizeVoiceText } from '@/lib/voice/text'
import { speakHindi } from '@/lib/voice/use-speech'
import { BottomSheet } from './bottom-sheet'
import { goldBtn, primaryBtn, secondaryBtn } from './form-ui'
import { NumberPad } from './number-pad'
import { VoiceButton } from './voice-button'

const YES = /(^| )(हां|हा|जी|yes|haan|लगाना|लगानी|चाहिए)( |$)/
const NO = /(^| )(नहीं|नही|ना|no|मत)( |$)/

/** A line drawing with the asked measurement in gold, so the question can be understood without reading. */
function MeasureDiagram({ kind }: { kind: Diagram }) {
  const gold = { stroke: 'var(--color-lux-gold)', strokeWidth: 5, strokeLinecap: 'round' as const, fill: 'none' }
  const line = { stroke: 'currentColor', strokeWidth: 2, fill: 'none', opacity: 0.55 }
  const stairs = 'M20 100 h22 v-16 h22 v-16 h22 v-16 h22 v-16 h22'
  return (
    <svg viewBox="0 0 160 116" className="mx-auto h-36 w-full max-w-64 text-lux-ink" aria-hidden="true">
      {kind === 'length' || kind === 'width' ? (
        <>
          <path d="M20 88 L70 50 L146 66 L96 106 Z" {...line} />
          {kind === 'length' ? <path d="M20 88 L96 106" {...gold} /> : <path d="M20 88 L70 50" {...gold} />}
        </>
      ) : null}
      {kind === 'wall-height' || kind === 'skirting' ? (
        <>
          <rect x="24" y="12" width="112" height="90" {...line} />
          {kind === 'wall-height' ? (
            <><path d="M24 40 H136 M52 40 V102 M80 40 V102 M108 40 V102 M24 71 H136" {...line} /><path d="M24 102 V40" {...gold} /></>
          ) : <path d="M24 98 H136" {...gold} strokeWidth={9} />}
        </>
      ) : null}
      {kind === 'door' ? <><rect x="16" y="10" width="128" height="94" {...line} /><path d="M58 104 V36 H102 V104" {...line} /><path d="M58 28 H102" {...gold} /></> : null}
      {kind === 'counter' ? <><path d="M20 56 H140 V104 H20 Z M60 56 V104 M100 56 V104" {...line} /><path d="M20 50 H140" {...gold} /></> : null}
      {kind === 'steps' ? <path d={stairs} {...gold} /> : null}
      {kind === 'riser' ? <><path d={stairs} {...line} /><path d="M42 100 v-16 M64 84 v-16 M86 68 v-16 M108 52 v-16" {...gold} /></> : null}
      {kind === 'stair-width' ? <><path d="M30 100 h80 M38 80 h80 M46 60 h80 M54 40 h80 M30 100 L54 40 M110 100 L134 40" {...line} /><path d="M30 104 h80" {...gold} /></> : null}
    </svg>
  )
}

export function GuidedQuestions({ open, spaces, onApply, onClose }: { open: boolean; spaces: SpaceInput[]; onApply: (spaceId: string, change: (space: SpaceInput) => SpaceInput) => void; onClose: () => void }) {
  // The list is fixed when the guide opens; answering must not reshuffle the questions.
  const [questions, setQuestions] = useState<ReturnType<typeof guidedQuestions>>([])
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!open) return
    const list = guidedQuestions(spaces)
    setQuestions(list)
    setIndex(0)
    setAnswers({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const q = questions[index]
  useEffect(() => {
    setMessage('')
    if (open && q) speakHindi(q.text)
  }, [open, q])

  if (!open) return null
  const next = () => (index + 1 < questions.length ? setIndex(index + 1) : onClose())
  const answer = (n: number) => {
    if (!q) return
    if (!Number.isFinite(n) || n < 0 || n > q.max) {
      setMessage('नंबर ठीक नहीं है — फिर से बताइए')
      return
    }
    setAnswers((a) => ({ ...a, [q.id]: String(n) }))
    onApply(q.spaceId, (s) => q.apply(s, n))
    next()
  }
  const heard = (text: string) => {
    if (!q) return
    const t = normalizeVoiceText(text)
    if (q.kind === 'yesno') {
      if (NO.test(t)) return answer(0)
      if (YES.test(t)) return answer(1)
      return setMessage('हाँ या नहीं बोलिए')
    }
    const n = parseSpokenNumber(text)
    if (n == null) return setMessage(`"${text}" — नंबर समझ नहीं आया`)
    // Shown first so a misheard number can be corrected before it is used.
    setAnswers((a) => ({ ...a, [q.id]: String(n) }))
    speakHindi(`${n} ${q.unit}`)
  }
  const typed = q ? answers[q.id] ?? '' : ''
  return (
    <BottomSheet
      open
      title={q ? `${q.spaceName} · ${index + 1}/${questions.length}` : 'सवाल'}
      onClose={onClose}
      footer={
        q ? (
          <div className="flex gap-2">
            <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)} aria-label="पिछला सवाल" className={secondaryBtn}><ArrowLeft className="size-6" aria-hidden="true" /></button>
            <button type="button" onClick={next} className={`${secondaryBtn} flex-1`}>छोड़ें</button>
            {q.kind === 'number' ? <button type="button" onClick={() => answer(Number(typed || q.value))} className={`${goldBtn} flex-[2]`}>ठीक है <ArrowRight className="size-6" aria-hidden="true" /></button> : null}
          </div>
        ) : null
      }
    >
      {q ? (
        <div className="flex flex-col gap-4">
          <MeasureDiagram kind={q.diagram} />
          <div className="flex items-start gap-3">
            <p className="flex-1 text-balance text-[22px] font-extrabold leading-snug">{q.text}</p>
            <button type="button" onClick={() => speakHindi(q.text)} aria-label="सवाल फिर सुनें" className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-lux-gold-soft"><Volume2 className="size-6" aria-hidden="true" /></button>
          </div>
          <VoiceButton compact label="जवाब बोलिए" onTranscript={heard} />
          {message ? <p role="alert" className="text-[15px] font-bold text-lux-rose">{message}</p> : null}
          {q.kind === 'yesno' ? (
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => answer(1)} className={`${primaryBtn} min-h-20 text-[20px]`}><Check className="size-7" aria-hidden="true" /> हाँ</button>
              <button type="button" onClick={() => answer(0)} className={`${secondaryBtn} min-h-20 text-[20px]`}><X className="size-7" aria-hidden="true" /> नहीं</button>
            </div>
          ) : (
            <>
              <p className="rounded-2xl bg-lux-canvas py-3 text-center text-[36px] font-extrabold tabular-nums leading-none">{typed || <span className="text-lux-muted">{q.value}</span>} <span className="text-[16px] font-bold text-lux-muted">{q.unit}{typed ? '' : ' (अनुमान)'}</span></p>
              <div className="flex flex-wrap gap-2">
                {q.shortcuts.map((n) => <button key={n} type="button" onClick={() => answer(n)} className="min-h-14 min-w-16 flex-1 rounded-2xl bg-lux-gold-soft text-[19px] font-extrabold tabular-nums">{n}</button>)}
              </div>
              <NumberPad value={typed} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
            </>
          )}
        </div>
      ) : (
        <p className="py-10 text-center text-[17px] font-bold">सब नाप मिल गई हैं</p>
      )}
    </BottomSheet>
  )
}
