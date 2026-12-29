'use client'

import { useState } from 'react'
import { ArrowLeft, ArrowRight, Bath, BedDouble, Check, CookingPot, Minus, Plus, Sofa, TreePine, Utensils, X, type LucideIcon } from 'lucide-react'
import type { Product } from '@/lib/types'
import { ROOMS } from './data.mjs'

export interface WizardResult { label: string; kind: string; width: number; depth: number; height: number; shape: 'rectangle' | 'L'; door: number; window: number; floorProductId: string; wallProductId: string; wallColor: string }

const ICONS: Record<string, LucideIcon> = { living: Sofa, kitchen: CookingPot, dining: Utensils, bedroom: BedDouble, bathroom: Bath, terrace: TreePine }
const COLOURS = ['#f4f1ea', '#e6e0d5', '#c7b9a8', '#a1a5a3', '#657b78', '#baa28d']
const STEPS = ['What room is it?', 'How big is it?', 'What shape is it?', 'Choose the floor', 'Choose the walls']
const card = 'rounded-2xl border-2 border-border bg-white aria-pressed:border-brand aria-pressed:bg-brand/5'

function Stepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.round(Math.max(min, Math.min(max, n)) * 10) / 10)
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border p-3">
      <span className="flex-1 text-[15px] font-bold">{label}</span>
      <button type="button" aria-label={`${label} less`} disabled={value <= min} onClick={() => set(value - step)} className="flex size-14 items-center justify-center rounded-full bg-app-bg disabled:opacity-40"><Minus className="size-6" /></button>
      <span className="w-16 text-center text-[24px] font-extrabold tabular-nums" aria-live="polite">{value}<span className="block text-[11px] font-semibold text-ink-muted">feet</span></span>
      <button type="button" aria-label={`${label} more`} disabled={value >= max} onClick={() => set(value + step)} className="flex size-14 items-center justify-center rounded-full bg-app-bg disabled:opacity-40"><Plus className="size-6" /></button>
    </div>
  )
}

function TilePick({ products, value, onPick }: { products: Product[]; value: string; onPick: (id: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {products.map((p) => (
        <button key={p.id} type="button" aria-pressed={p.id === value} onClick={() => onPick(p.id === value ? '' : p.id)} className={`${card} overflow-hidden text-left`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" src={p.texture} alt="" className="aspect-square w-full object-cover" />
          <span className="line-clamp-2 block p-1.5 text-[12px] font-semibold leading-snug">{p.name}</span>
        </button>
      ))}
    </div>
  )
}

export function RoomWizard({ products, onCancel, onDone }: { products: Product[]; onCancel: () => void; onDone: (result: WizardResult) => void }) {
  const [step, setStep] = useState(0)
  const [r, setR] = useState<WizardResult>({ label: 'Living room', kind: 'living', width: 12, depth: 12, height: 10, shape: 'rectangle', door: 3, window: 4, floorProductId: '', wallProductId: '', wallColor: COLOURS[1] })
  const change = (patch: Partial<WizardResult>) => setR((old) => ({ ...old, ...patch }))
  const tiles = products.filter((p) => p.texture)
  return (
    <div role="dialog" aria-modal="true" aria-label="Build a room" className="absolute inset-0 z-20 flex flex-col bg-white text-ink">
      <div className="flex items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <h2 className="flex-1 text-[20px] font-extrabold">{STEPS[step]}</h2>
        <button type="button" aria-label="Close" onClick={onCancel} className="flex size-12 items-center justify-center rounded-full"><X className="size-6" /></button>
      </div>
      <div className="flex gap-1.5 px-3 py-2" role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of 5`}>
        {STEPS.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-brand-strong' : 'bg-border'}`} />)}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {step === 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {ROOMS.map((room) => {
              const Icon = ICONS[room.kind] ?? Sofa
              return <button key={room.id} type="button" aria-pressed={r.kind === room.kind} onClick={() => { change({ kind: room.kind, label: room.label }); setStep(1) }} className={`${card} flex min-h-28 flex-col items-center justify-center gap-2`}><Icon className="size-9 text-brand" aria-hidden="true" /><span className="text-[15px] font-bold">{room.label}</span></button>
            })}
          </div>
        ) : step === 1 ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-2">
              {[[8, 10], [10, 10], [10, 12], [12, 12], [12, 14], [14, 16], [15, 18], [18, 20]].map(([w, d]) => <button key={`${w}-${d}`} type="button" aria-pressed={r.width === w && r.depth === d} onClick={() => change({ width: w, depth: d })} className={`${card} min-h-14 text-[14px] font-bold tabular-nums`}>{w} × {d}</button>)}
            </div>
            <Stepper label="Width" value={r.width} min={8} max={40} step={0.5} onChange={(width) => change({ width })} />
            <Stepper label="Length" value={r.depth} min={8} max={40} step={0.5} onChange={(depth) => change({ depth })} />
            <Stepper label="Wall height" value={r.height} min={8} max={16} step={0.5} onChange={(height) => change({ height })} />
          </div>
        ) : step === 2 ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {(['rectangle', 'L'] as const).map((shape) => (
                <button key={shape} type="button" aria-pressed={r.shape === shape} onClick={() => change({ shape })} className={`${card} flex min-h-36 flex-col items-center justify-center gap-3`}>
                  <svg viewBox="0 0 60 60" className="size-16" aria-hidden="true"><path d={shape === 'L' ? 'M5 5h50v31H36v19H5z' : 'M5 5h50v50H5z'} fill="#dfe6e2" stroke="#24423a" strokeWidth="3" /></svg>
                  <span className="text-[15px] font-bold">{shape === 'L' ? 'L shape' : 'Straight'}</span>
                </button>
              ))}
            </div>
            <Stepper label="Door width" value={r.door} min={2} max={4} step={0.5} onChange={(door) => change({ door })} />
            <Stepper label="Window width" value={r.window} min={1} max={7} step={0.5} onChange={(window) => change({ window })} />
          </div>
        ) : step === 3 ? (
          <TilePick products={tiles} value={r.floorProductId} onPick={(floorProductId) => change({ floorProductId })} />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-6 gap-2">
              {COLOURS.map((c) => <button key={c} type="button" aria-label={`Paint ${c}`} aria-pressed={!r.wallProductId && r.wallColor === c} onClick={() => change({ wallColor: c, wallProductId: '' })} style={{ background: c }} className="aspect-square min-h-12 rounded-full border-2 border-border aria-pressed:ring-4 aria-pressed:ring-brand" />)}
            </div>
            <TilePick products={tiles} value={r.wallProductId} onPick={(wallProductId) => change({ wallProductId })} />
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {step > 0 ? <button type="button" aria-label="Previous step" onClick={() => setStep(step - 1)} className="flex size-14 items-center justify-center rounded-2xl border border-border"><ArrowLeft className="size-6" /></button> : null}
        <button type="button" onClick={() => (step < 4 ? setStep(step + 1) : onDone(r))} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-strong text-[17px] font-bold text-white">
          {step < 4 ? <>Next <ArrowRight className="size-5" aria-hidden="true" /></> : <>Show my room <Check className="size-6" aria-hidden="true" /></>}
        </button>
      </div>
    </div>
  )
}
