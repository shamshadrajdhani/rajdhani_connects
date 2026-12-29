'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Box, Camera } from 'lucide-react'
import type { Product } from '@/lib/types'
import { RoomStudio } from './room-studio'
import { TileVisualizer } from './tile-visualizer'

export function VisualizerModes({ products, templates, saved, cart }: { products: Product[]; templates: any[]; saved: any[]; cart?: ReactNode }) {
  const router = useRouter()
  const [mode, setMode] = useState<'studio' | 'photo'>('studio')
  const [openedPhoto, setOpenedPhoto] = useState(false)
  const pick = (next: 'studio' | 'photo') => {
    if (next === 'photo') setOpenedPhoto(true)
    setMode(next)
  }
  return (
    <div data-studio className="flex h-[calc(100dvh-4.75rem-env(safe-area-inset-bottom))] min-h-[420px] flex-col">
      <header className="flex shrink-0 items-center gap-2 bg-navy px-1.5 pb-1 pt-[calc(env(safe-area-inset-top)+0.25rem)]">
        <h1 className="sr-only">Visualizer</h1>
        <button type="button" aria-label="Go back" onClick={() => (window.history.length > 1 ? router.back() : router.push('/contractor'))} className="flex size-12 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-gold"><ArrowLeft className="size-6" /></button>
        <nav aria-label="Visualizer mode" className="mx-auto grid min-w-0 max-w-sm flex-1 grid-cols-2 gap-1 rounded-full bg-white/10 p-1">
          {([['studio', '3D room', Box], ['photo', 'My photo', Camera]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => pick(id)} className="flex min-h-11 items-center justify-center gap-2 rounded-full text-[14px] font-bold text-white aria-pressed:bg-white aria-pressed:text-navy focus-visible:outline-2 focus-visible:outline-gold"><Icon className="size-5" aria-hidden="true" />{label}</button>
          ))}
        </nav>
        {cart}
      </header>
      <div hidden={mode !== 'studio'} className="min-h-0 flex-1"><RoomStudio templates={templates} saved={saved} products={products} /></div>
      {openedPhoto ? <div hidden={mode !== 'photo'} className="min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-2xl"><TileVisualizer products={products} /></div></div> : null}
    </div>
  )
}
