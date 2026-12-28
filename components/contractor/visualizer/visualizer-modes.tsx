'use client'

import { useState } from 'react'
import type { Product } from '@/lib/types'
import { RoomStudio } from './room-studio'
import { TileVisualizer } from './tile-visualizer'

export function VisualizerModes({products,templates,saved}:{products:Product[];templates:any[];saved:any[]}){
  const [mode,setMode]=useState<'studio'|'photo'>('studio')
  const [openedPhoto,setOpenedPhoto]=useState(false)
  return <>
    <nav data-studio className="grid grid-cols-2 gap-2 px-3 pt-3 sm:px-4" aria-label="Visualizer mode">
      <button type="button" aria-pressed={mode==='studio'} onClick={()=>setMode('studio')} className={'rounded-xl border p-3 text-left '+(mode==='studio'?'border-brand bg-brand-strong text-white':'border-border bg-white text-ink')}><span className="block text-sm font-bold">3D Room Studio</span><span className="block text-[11px] opacity-80">Explore rooms and apply tiles</span></button>
      <button type="button" aria-pressed={mode==='photo'} onClick={()=>{setOpenedPhoto(true);setMode('photo')}} className={'rounded-xl border p-3 text-left '+(mode==='photo'?'border-brand bg-brand-strong text-white':'border-border bg-white text-ink')}><span className="block text-sm font-bold">My Room Photo</span><span className="block text-[11px] opacity-80">Try materials on your photo</span></button>
    </nav>
    <div hidden={mode!=='studio'}><RoomStudio templates={templates} saved={saved} products={products}/></div>
    {openedPhoto&&<div className="mx-auto max-w-2xl" hidden={mode!=='photo'}><TileVisualizer products={products}/></div>}
  </>
}
