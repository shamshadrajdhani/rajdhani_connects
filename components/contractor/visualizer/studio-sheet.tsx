'use client'

import { useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'

export type SheetSize = 'closed' | 'peek' | 'half' | 'full'
const HEIGHT: Record<SheetSize, number> = { closed: 0, peek: 26, half: 52, full: 92 }
const ORDER: SheetSize[] = ['closed', 'peek', 'half', 'full']

/** How much of the room picture gives way. A full sheet covers it, so the picture stays at half. */
export const sheetInset = (size: SheetSize) => `${Math.min(HEIGHT[size], HEIGHT.half)}%`

/** Bottom sheet with four positions, dragged by its handle or moved with its buttons. Side panel on wide screens. */
export function StudioSheet({ size, title, onSize, children }: { size: SheetSize; title: string; onSize: (size: SheetSize) => void; children: ReactNode }) {
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ y: number; height: number; parent: number } | null>(null)
  const ref = useRef<HTMLElement>(null)
  if (size === 'closed') return null
  const move = (step: number) => onSize(ORDER[Math.max(0, Math.min(3, ORDER.indexOf(size) + step))])
  const end = () => {
    if (start.current && drag != null) onSize(ORDER.reduce((best, s) => (Math.abs(HEIGHT[s] - drag) < Math.abs(HEIGHT[best] - drag) ? s : best)))
    start.current = null
    setDrag(null)
  }
  return (
    <section
      ref={ref}
      aria-label={title}
      data-sheet={size}
      style={{ height: `${drag ?? HEIGHT[size]}%` }}
      className={`absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-3xl bg-white text-ink shadow-[0_-8px_30px_rgba(22,29,34,0.25)] lg:static lg:!h-full lg:w-[390px] lg:shrink-0 lg:rounded-none ${drag == null ? 'transition-[height] duration-200 motion-reduce:transition-none' : ''}`}
    >
      <div
        className="flex shrink-0 touch-none cursor-grab items-center gap-1 px-3 pt-1 lg:cursor-default"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return
          const parent = ref.current!.parentElement!.clientHeight
          start.current = { y: e.clientY, height: HEIGHT[size], parent }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (start.current) setDrag(Math.max(4, Math.min(92, start.current.height + ((start.current.y - e.clientY) / start.current.parent) * 100)))
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <h3 className="flex-1 py-3 text-[17px] font-bold">{title}</h3>
        <span className="absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-border lg:hidden" aria-hidden="true" />
        <button type="button" aria-label="Make panel smaller" disabled={size === 'peek'} onClick={() => move(-1)} className="flex size-12 items-center justify-center rounded-full disabled:opacity-30 lg:hidden"><ChevronDown className="size-6" /></button>
        <button type="button" aria-label="Make panel bigger" disabled={size === 'full'} onClick={() => move(1)} className="flex size-12 items-center justify-center rounded-full disabled:opacity-30 lg:hidden"><ChevronUp className="size-6" /></button>
        <button type="button" aria-label="Close panel" onClick={() => onSize('closed')} className="flex size-12 items-center justify-center rounded-full"><X className="size-6" /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-6 pt-1 [&>*]:shrink-0">{children}</div>
    </section>
  )
}
