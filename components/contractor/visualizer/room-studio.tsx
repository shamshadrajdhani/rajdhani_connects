'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Product } from '@/lib/types'
import { useContractor } from '@/components/contractor/contractor-store'
import { useCart } from '@/components/contractor/cart/cart-store'
import { ROOMS, SURFACES, finishFor, surfaceSize, type Surface, type Room, type Finish, type Designs } from './data.mjs'
import type { RoomEngine } from './room-engine.mjs'
import { shapeArea, openings, estimate, layoutPlan } from './plan.mjs'
import { shareRoom } from '@/app/contractor/studio-actions'
import { HousePlan } from './house-plan'
import { ProjectQuote } from './project-quote'
import { overlaps } from './project.mjs'
import { ARPreview } from './ar-preview'
function download(blob:Blob,name:string){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const button = 'rounded-lg border border-border bg-white px-3 py-2.5 text-xs font-semibold text-ink transition hover:bg-app-bg disabled:opacity-40'
const primary = 'rounded-lg bg-brand-strong px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-40'
const field = 'min-w-0 w-full rounded-lg border border-border bg-white px-2.5 py-2 text-sm text-ink'
const panel = 'rounded-2xl border border-border bg-white p-3.5 shadow-sm'
const palette = ['#f4f1ea','#e6e0d5','#c7b9a8','#a1a5a3','#657b78','#394f66','#baa28d','#90614a','#3f423e','#24272a']
type View = 'orbit'|'interior'
type Dimensions=Record<string,Partial<Room>>
function bounded(n: unknown, fallback:number, min:number,max:number){return typeof n==='number'&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback}
function layoutRooms(dim:Dimensions):Room[]{
  const slots=ROOMS.map((r,i)=>dim[r.id]?.slot??i)
  const valid=new Set(slots).size===6&&slots.every(n=>Number.isInteger(n)&&n>=0&&n<6)
  const extra=Object.keys(dim).filter(id=>/^room-[a-z0-9]{1,12}$/.test(id)).slice(0,12).map(id=>({...ROOMS[0],id,label:'Custom room',width:12,depth:12}))
  return layoutPlan([...ROOMS,...extra].map((r,i)=>{
    const p=dim[r.id]??{}
    return {...r,width:bounded(p.width,r.width,8,40),depth:bounded(p.depth,r.depth,8,40),height:bounded(p.height,r.height,8,16),slot:i<6&&valid?slots[i]:i,level:Math.round(bounded(p.level,0,0,2)),planX:typeof p.planX==='number'?bounded(p.planX,20,0,200):undefined,planZ:typeof p.planZ==='number'?bounded(p.planZ,20,0,200):undefined,furnX:bounded(p.furnX,0,-3,3),furnZ:bounded(p.furnZ,0,-3,3),furnAngle:bounded(p.furnAngle,0,-180,180),
      kind:ROOMS.find(x=>x.kind===p.kind)?.kind??r.kind,label:typeof p.label==='string'?p.label.slice(0,45):r.label,
      shape:p.shape==='L'?'L':'rectangle',steps:p.steps===true,door:bounded(p.door,2.6,2,4),window:bounded(p.window,4,1,7),doorPos:bounded(p.doorPos,.83,0,1),windowPos:bounded(p.windowPos,.31,0,1)}
  }))



}
function validatedDesigns(input:unknown,products:Product[]):Designs{
  if(!input||typeof input!=='object')return {}
  const out:Designs={}
  for(const roomId of Object.keys(input).filter(id=>ROOMS.some(r=>r.id===id)||/^room-[a-z0-9]{1,12}$/.test(id)).slice(0,18))for(const {id} of SURFACES){
    const p=(input as Designs)[roomId]?.[id];if(!p||typeof p!=='object')continue
    const f=finishFor(id)
    out[roomId]??={}
    out[roomId][id]={mode:p.mode==='tile'&&products.some(x=>x.id===p.productId&&x.texture)?'tile':'paint',productId:typeof p.productId==='string'?p.productId:'',color:/^#[0-9a-f]{6}$/i.test(p.color)?p.color:f.color,accent:products.find(x=>x.id===p.accent)?.id,face:products.find(x=>x.id===p.productId)?.studio?.faces.find(x=>x===p.face),zone:['half','band','skirting','border'].includes(p.zone??'')?p.zone:'full',layout:['checker','bookmatch','basket','chevron'].includes(p.layout)||p.layout==='staggered'||p.layout==='diagonal'||p.layout==='herringbone'?p.layout:'straight',rotation:bounded(p.rotation,0,0,270),grout:/^#[0-9a-f]{6}$/i.test(p.grout)?p.grout:f.grout,groutMm:bounded(p.groutMm,2,0,10),gloss:bounded(p.gloss,.28,0,.95)}
  }
  return out
}
function NumberInput({label,value,min,max,onChange,step=1}:{label:string;value:number;min:number;max:number;onChange:(n:number)=>void;step?:number}){
  const [draft,setDraft]=useState(String(value))
  useEffect(()=>{setDraft(String(value))},[value])
  return <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-ink-muted">{label}<input className={field} type="number" min={min} max={max} step={step} value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>{const n=draft.trim()===''?value:Number(draft);const next=bounded(n,value,min,max);setDraft(String(next));onChange(next)}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>
}

export function RoomStudio({products,templates,saved}:{products:Product[];templates:Room[];saved:{room:string;dimensions:Room;finishes:Designs[string]}[]}){
  const [compact,setCompact]=useState(false),[tourLength,setTourLength]=useState(12),[tourScope,setTourScope]=useState('room')
  const [night,setNight]=useState(false),[quality,setQuality]=useState('balanced'),[filming,setFilming]=useState(false)
  const [plans,setPlans]=useState(saved),[busy,setBusy]=useState(false)
  const [rates,setRates]=useState([0,4,.3,0,0,0])
  const {profile}=useContractor()
  const {add,quantityOf}=useCart()
  const [loadedKey,setLoadedKey]=useState('')
  const [designs,setDesigns]=useState<Designs>({})
  const [dimensions,setDimensions]=useState<Dimensions>({})
  const [roomId,setRoomId]=useState('living')
  const [surface,setSurface]=useState<Surface>('floor')
  const [house,setHouse]=useState(false)
  const [view,setView]=useState<View>('orbit')
  const [before,setBefore]=useState(false)
  const [furniture,setFurniture]=useState(true)
  const [roof,setRoof]=useState(false)
  const [lighting,setLighting]=useState(.6)
  const [query,setQuery]=useState('')
  const [category,setCategory]=useState('')
  const [ready,setReady]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [fullscreen,setFullscreen]=useState(false)
  const [waste,setWaste]=useState(10)
  const [pack,setPack]=useState(4)
  const [deduction,setDeduction]=useState(0)
  const [widthMm,setWidthMm]=useState(600)
  const [heightMm,setHeightMm]=useState(600)
  const [price,setPrice]=useState(0)
  const [force,setForce]=useState(0)
  const host=useRef<HTMLDivElement>(null)
  const engine=useRef<RoomEngine|null>(null)
  const storageKey='rc_room_design_v1_'+profile.id
  const rooms=useMemo(()=>layoutRooms(dimensions),[dimensions])
  const room=rooms.find(r=>r.id===roomId)??rooms[0]
  const finish=finishFor(surface,designs[room.id]?.[surface])
  const selected=products.find(p=>p.id===finish.productId&&finish.mode==='tile')
  const categories=useMemo(()=>Array.from(new Set(products.map(p=>p.category))),[products])
  const filtered=useMemo(()=>products.filter(p=>p.texture&&(!category||p.category===category)&&(!query||[p.name,p.brand,p.category,p.description].join(' ').toLowerCase().includes(query.toLowerCase().trim()))),[products,query,category])
  const latest=useRef({rooms,designs,products,roomId,house,view,before,roof,furniture,lighting,surface})
  useEffect(()=>{latest.current={rooms,designs,products,roomId,house,view,before,roof,furniture,lighting,surface}},[rooms,designs,products,roomId,house,view,before,roof,furniture,lighting,surface])
  useEffect(()=>{
    setLoadedKey('')
    try{const raw=JSON.parse(localStorage.getItem(storageKey)??'{}');setDesigns(validatedDesigns(raw.designs,products));setDimensions(raw.dimensions&&typeof raw.dimensions==='object'?raw.dimensions:{});}catch{setDesigns({});setDimensions({})}
    setLoadedKey(storageKey)
    // Catalogue changes are handled by the renderer; restore only when contractor changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[storageKey])
  useEffect(()=>{if(loadedKey===storageKey)try{localStorage.setItem(storageKey,JSON.stringify({designs,dimensions}))}catch{}},[storageKey,loadedKey,designs,dimensions])
  useEffect(()=>{
    let cancelled=false
    setReady(false);setError('')
    if(!host.current)return
    import('./room-engine.mjs').then(({createRoomEngine})=>{
      if(cancelled||!host.current)return
      const instance=createRoomEngine(host.current,{select:(id,s)=>{if(latest.current.house)setHouse(false);setRoomId(id);setSurface(s);setBefore(false);setNotice('')},error:setError})
      engine.current=instance;const x=latest.current
      instance.build(x.rooms);instance.applyDesigns(x.designs,x.products,x.before);instance.setView(x.roomId,x.house,x.view)
      instance.markSelected(x.roomId,x.surface);instance.setLighting(x.lighting);instance.setRoof(x.roof);instance.setFurniture(x.furniture);setReady(true)
    }).catch(()=>{if(!cancelled)setError('3D could not start on this device. Try again, or use My Room Photo. A browser with WebGL 2 is required.')})
    return()=>{cancelled=true;engine.current?.dispose();engine.current=null}
  },[force])
  useEffect(()=>{if(ready)engine.current?.build(rooms)},[rooms,ready])
  useEffect(()=>{if(ready){engine.current?.setLighting(lighting);engine.current?.setFurniture(furniture);engine.current?.setRoof(roof)}},[ready,lighting,furniture,roof])
  useEffect(()=>{if(ready)engine.current?.applyDesigns(designs,products,before)},[ready,designs,products,before,rooms])
  useEffect(()=>{if(ready)engine.current?.setView(roomId,house,view)},[ready,roomId,house,view,rooms])
  useEffect(()=>{if(ready)engine.current?.markSelected(roomId,surface)},[ready,roomId,surface])
  useEffect(()=>{setWidthMm(selected?.tileSizeMm?.width??600);setHeightMm(selected?.tileSizeMm?.height??600);setPack(selected?.studio?.pack??4);setPrice(selected?.studio?.price??0);setDeduction(0);setNotice('')},[selected?.id,roomId,surface,selected?.tileSizeMm?.width,selected?.tileSizeMm?.height])
  useEffect(()=>{if(ready)engine.current?.style(quality,night)},[quality,night,ready,rooms])
  useEffect(()=>{if(!fullscreen)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setFullscreen(false)};document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey)},[fullscreen])

  function update(change:Partial<Finish>){
    setBefore(false);setNotice('')
    setDesigns(old=>({...old,[roomId]:{...old[roomId],[surface]:{...finishFor(surface,old[roomId]?.[surface]),...change}}}))
  }
  function applyWalls(){setBefore(false);setDesigns(old=>({...old,[roomId]:{...old[roomId],...Object.fromEntries(['front','back','left','right'].map(id=>[id,{...finish}]))}}));setNotice('Finish applied to all four walls.')}
  function selectRoom(id:string){setRoomId(id);setSurface('floor');setHouse(false);setBefore(false);setRoof(false);setNotice('')}
  function changeDimension(key:'width'|'depth'|'height',value:number){if(room.planX!=null||room.planZ!=null){const candidate={...room,[key]:value};if(rooms.some(r=>r.id!==room.id&&overlaps(r,candidate))){setNotice('Room overlaps another room. Move it first.');return}}setDimensions(old=>({...old,[roomId]:{width:room.width,depth:room.depth,height:room.height,...old[roomId],[key]:value}}))}
  function clearSurface(){setDesigns(old=>{const next={...old,[roomId]:{...old[roomId]}};delete next[roomId][surface];return next});setBefore(false);setNotice('Surface reset.')}
  function clearRoom(){setDesigns(old=>{const next={...old};delete next[roomId];return next});setBefore(false);setNotice('Room finishes reset.')}
  async function save(share=false){
    try{
      if(!engine.current)return
      const data=engine.current.snapshot()
      const name='rajdhani-'+(house?'house':roomId)+'-design.png'
      if(share){const blob=await (await fetch(data)).blob();const file=new File([blob],name,{type:'image/png'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Rajdhani Connects room design'});return}}
      const a=document.createElement('a');a.href=data;a.download=name;a.click();setNotice(share?'Image saved. You can share it from your downloads.':'Image saved.')
    }catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError('Could not export the image. Check image permissions and try again.')}
  }
  function editRoom(change:Partial<Room>){setDimensions(old=>({...old,[roomId]:{...old[roomId],...change}}))}
  function movePlan(id:string,change:Partial<Room>){setDimensions(old=>({...old,[id]:{...old[id],...change}}))}
  function addRoom(){
    if(rooms.length>=18)return
    const id='room-'+Date.now().toString(36),planX=Math.max(0,...rooms.filter(r=>!r.level).map(r=>r.x/.3048+r.width/2))+7
    if(planX>194){setNotice('No space. Move existing rooms or use another floor.');return}
    movePlan(id,{label:'New room',width:12,depth:12,height:10,kind:'living',planX,planZ:7,level:0});selectRoom(id)
  }
  const savedRoom=plans.find(p=>p.room===roomId)
  async function sync(remove=false){
    setBusy(true)
    const plan={room:roomId,dimensions:room,finishes:designs[roomId]??{}}
    try{await shareRoom(remove?roomId:plan,remove);setPlans(old=>[...(remove?[]:[plan]),...old.filter(x=>x.room!==roomId)]);setNotice(remove?'Removed shared copy':'Saved with store')}
    catch{setError('Unable to update store copy. Your local design is unchanged.')}finally{setBusy(false)}
  }
  async function record(){
    if(!engine.current)return
    setFilming(true)
    try{const clip=await engine.current.film(tourLength,tourScope==='project');download(clip,'room-tour.'+(clip.type.includes('mp4')?'mp4':'webm'))}
    catch{setError('Video recording unavailable. Try exporting a photo.')}finally{setFilming(false)}
  }
  const area=Math.max(0,shapeArea(room,surface)-deduction)
  const result=estimate(area,widthMm,heightMm,pack,waste,price,...rates)
  const info=result&&{...result,area}
  const mixed=finish.layout==='checker'||(finish.zone&&finish.zone!=='full')
  const quote=info?['Rajdhani Connects • Estimate',room.label+' / '+surface,selected?.name??'Custom tile',widthMm+' × '+heightMm+' mm • '+finish.layout,
    area.toFixed(2)+' sq ft • '+waste+'% waste',info.tiles+' tiles • '+info.boxes+' boxes × ₹'+price+' ('+pack+' pcs/box)',
    'Adhesive '+info.bags+' × 20 kg @ ₹'+rates[4]+' per bag','Grout '+info.kg+' kg @ ₹'+rates[5]+'/kg',
    'Labour ₹'+rates[0]+'/sq ft • Transport ₹'+rates[3],'Estimated ₹'+info.total.toFixed(2),
    'Zero rates excluded. Verify site measurements, stock and cutting before ordering.'].join('\n'):''
  function printQuote(){const w=window.open('','_blank');if(!w){setError('Allow pop-ups to print.');return}
    const p=w.document.createElement('div');p.style.cssText='white-space:pre-line;font:16px/2 sans-serif;margin:32px';p.textContent=quote;w.document.body.append(p);w.document.title='Rajdhani estimate';w.print()}
  const [sw,sh]=surfaceSize(room,surface)
  const accent=products.find(x=>x.id===finish.accent)
  const edge=.06*Math.min(sw,sh)
  const zoneShare=finish.zone==='half'?.5:finish.zone==='band'?.36:finish.zone==='skirting'?.4/sh:finish.zone==='border'?1-(sw-2*edge)*(sh-2*edge)/(sw*sh):0
  const portion=(1-zoneShare)*(finish.layout==='checker'?.5:1)
  const splitItems=[{product:selected,part:area*portion},{product:accent,part:area*(1-portion)}]
  const ratio=selected?.tileSizeMm?Math.max(selected.tileSizeMm.width,selected.tileSizeMm.height)/Math.min(selected.tileSizeMm.width,selected.tileSizeMm.height):0
  const herringboneAllowed=ratio>=1.98&&ratio<=4.02&&Math.abs(ratio-Math.round(ratio))<.02
  const cartUnit=(selected?.unit??'').toLowerCase()
  const quantity=info&&selected?(/^(box|boxes|carton|cartons|pack|packs)$/.test(cartUnit)?info.boxes:/^(pc|pcs|piece|pieces|tile|tiles|nos|nos\.)$/.test(cartUnit)?info.tiles:/^(sq\.?\s*ft|sqft|square feet|ft²)$/.test(cartUnit)?Math.ceil(info.area*(1+waste/100)):null):null
  function addSelection(){if(!selected)return;if(quantity&&quantity>0){add(selected,quantity);setNotice('Added '+quantity+' '+selected.unit+' to your cart.')}else if(quantityOf(selected.id)===0){add(selected);setNotice('Product added for enquiry. Confirm selling-unit quantity with the store.')}else setNotice('This product is already in your cart.')}

  return <main className="flex flex-col gap-3 p-3 sm:p-4">
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-base font-bold text-ink">3D Room Studio</h2><p className="text-xs text-ink-muted">Choose a room, tap a surface and try your favourite finish.</p></div>
        <button className={house?primary:button} onClick={()=>{setHouse(!house);setRoof(false);setBefore(false)}}>{house?'Open selected room':'Whole house'}</button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {rooms.map(r=><button key={r.id} type="button" aria-pressed={r.id===roomId&&!house} className={(r.id===roomId&&!house?'border-brand bg-brand/10 text-brand-strong':'border-border bg-white text-ink')+' rounded-xl border px-2.5 py-3 text-left'} onClick={()=>selectRoom(r.id)}><span className="block text-xs font-semibold">{r.label}</span><span className="mt-1 block text-[11px] text-ink-muted">{r.width} × {r.depth} ft</span></button>)}
      </div>
    </section>
    <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)] xl:items-start">
      <section className={fullscreen?'fixed inset-0 z-[100] flex flex-col gap-2 bg-[#161d22] p-2':(compact?'sticky top-0 z-20 ':'')+'xl:sticky xl:top-16 min-w-0 overflow-hidden rounded-2xl border border-border bg-white shadow-sm'}>
        <div className={fullscreen?'relative min-h-0 flex-1 overflow-hidden rounded-xl':compact?'relative h-[30svh] w-full overflow-hidden':'relative aspect-[4/3] min-h-[280px] max-h-[64vh] w-full overflow-hidden bg-[#e4e5e2] sm:aspect-[16/10]'}>
          <div ref={host} className="absolute inset-0"/>
          {!ready&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#e4e5e2] p-5 text-center text-sm text-[#253331]"><p>{error||'Preparing your 3D room…'}</p>{error&&<button className={button} onClick={()=>setForce(x=>x+1)}>Retry 3D</button>}</div>}
          {ready&&<><div className="pointer-events-none absolute top-3 left-3 rounded-xl bg-white/90 px-3 py-2 shadow-sm"><p className="text-xs font-bold text-ink">{house?'Whole house':room.label}</p><p className="text-[11px] text-ink-muted">{before?'Original finish':SURFACES.find(x=>x.id===surface)?.label+' · '+sw+' × '+sh+' ft'}</p></div><div className="absolute right-2 bottom-2 flex gap-1"><button aria-label="Zoom out" className="rounded-lg bg-white/95 px-3 py-2 font-bold text-ink shadow" onClick={()=>engine.current?.zoom(1.18)}>−</button><button aria-label="Zoom in" className="rounded-lg bg-white/95 px-3 py-2 font-bold text-ink shadow" onClick={()=>engine.current?.zoom(.85)}>+</button><button className="rounded-lg bg-white/95 px-3 py-2 text-xs font-bold text-ink shadow" onClick={()=>setFullscreen(v=>!v)}>{fullscreen?'Exit':'Full screen'}</button></div></>}
        </div>
        {!fullscreen&&<div className="flex gap-2 p-2 text-xs"><select aria-label="Tour scope" className={button} value={tourScope} onChange={e=>setTourScope(e.target.value)}><option value="room">Current room</option><option value="project">Every room</option></select><select aria-label="Seconds per room" className={button} value={tourLength} onChange={e=>setTourLength(+e.target.value)}>{[8,12,20].map(n=><option key={n} value={n}>{n}s per room</option>)}</select></div>}
        {!fullscreen&&<button className="w-full bg-slate-900 py-2 text-xs font-semibold text-white xl:hidden" onClick={()=>setCompact(!compact)}>{compact?'Expand preview & controls':'Pin preview while choosing tiles'}</button>}
        <div className={compact&&!fullscreen?'hidden xl:block':''}>
        <div className={'flex flex-wrap items-center gap-2 p-2 '+(fullscreen?'text-white':'')}>
          <button className={view==='orbit'?primary:button} disabled={house||!ready} onClick={()=>{setView('orbit');setRoof(false)}}>3D orbit</button>
          <button className={view==='interior'?primary:button} disabled={house||!ready} onClick={()=>{setView('interior');setRoof(false)}}>Inside room</button>
          <button className={button} disabled={!ready} onClick={()=>engine.current?.setView(roomId,house,view)}>Reset camera</button>
          <button className={furniture?primary:button} disabled={!ready} aria-pressed={furniture} onClick={()=>setFurniture(v=>!v)}>Furniture {furniture?'on':'off'}</button>
          <button className={roof?primary:button} disabled={!ready||(!house&&view==='orbit')} aria-pressed={roof} onClick={()=>setRoof(v=>!v)}>Roof {roof?'on':'off'}</button>
          <button className={before?primary:button} disabled={!ready} aria-pressed={before} onClick={()=>setBefore(v=>!v)}>{before?'Show design':'Before / after'}</button>
          <select aria-label="Render quality" className={button} value={quality} onChange={e=>setQuality(e.target.value)}><option value="lite">Lite</option><option value="balanced">Balanced</option><option value="ultra">HD</option></select>
          <button className={button} onClick={()=>setNight(!night)}>{night?'☾ Night':'☀ Day'}</button>
          <button className={button} disabled={!ready||filming} onClick={record}>{filming?'Recording…':'Record tour'}</button>{filming&&<button className={button} onClick={()=>engine.current?.cancelFilm()}>Stop & save</button>}
        </div>
        {!house&&view==='interior'&&ready&&<div className="flex flex-wrap items-center justify-center gap-1.5 px-3 pb-2" aria-label="Walkthrough controls"><button className={button} onClick={()=>engine.current?.move(0,-1)}>← Left</button><button className={button} onClick={()=>engine.current?.move(1,0)}>↑ Forward</button><button className={button} onClick={()=>engine.current?.move(-1,0)}>↓ Back</button><button className={button} onClick={()=>engine.current?.move(0,1)}>Right →</button></div>}
        <div className={'flex flex-wrap gap-2 px-3 pb-3 '+(fullscreen?'text-white':'text-ink-muted')}><p className="text-xs">Drag to rotate · pinch or use +/− to zoom · tap a wall or floor</p><label className="flex flex-1 items-center gap-2 text-xs">Lighting<input aria-label="Room lighting" type="range" min={0} max={1} step={.05} value={lighting} onChange={e=>setLighting(Number(e.target.value))} className="min-w-[70px] flex-1 accent-brand"/></label></div>
        </div>
      </section>
      <div className="flex min-w-0 flex-col gap-3">
        <HousePlan rooms={rooms} selected={roomId} onSelect={selectRoom} onMove={movePlan}/>
        <div className="flex flex-wrap gap-2"><button className={button} disabled={rooms.length>=18} onClick={addRoom}>+ Add custom room</button>{roomId.startsWith('room-')&&<button className={button} onClick={()=>{setDimensions(old=>{const next={...old};delete next[roomId];return next});clearRoom();selectRoom('living')}}>Remove custom room locally</button>}</div>
        <ProjectQuote rooms={rooms} designs={designs} products={products} waste={waste} rates={rates}/>
        <section className={panel}>
          <h3 className="text-sm font-bold text-ink">Room measurements</h3><p className="mb-2 text-xs text-ink-muted">Enter your actual dimensions in feet.</p>
          <div className="grid grid-cols-3 gap-2"><NumberInput label="Width (ft)" min={8} max={40} step={.5} value={room.width} onChange={n=>changeDimension('width',n)}/><NumberInput label="Depth (ft)" min={8} max={40} step={.5} value={room.depth} onChange={n=>changeDimension('depth',n)}/><NumberInput label="Height (ft)" min={8} max={16} step={.5} value={room.height} onChange={n=>changeDimension('height',n)}/></div>
          <details className="mt-3 text-xs"><summary className="cursor-pointer font-semibold">Floor plan, openings & steps</summary>
          <div className="mt-3 grid grid-cols-2 gap-2">
          <button className={button} onClick={()=>editRoom({shape:room.shape==='L'?'rectangle':'L'})}>{room.shape==='L'?'L-shaped':'Rectangle'} · Change</button>
          <button className={room.steps?primary:button} onClick={()=>editRoom({steps:!room.steps})}>Steps</button>
          <NumberInput label="Door width (ft)" min={2} max={4} step={.1} value={room.door!} onChange={door=>editRoom({door})}/>
          <NumberInput label="Window width (ft)" min={1} max={7} step={.1} value={room.window!} onChange={v=>editRoom({window:v})}/>
          {(['doorPos','windowPos'] as const).map((key,i)=><label key={key}>{i?'Window':'Door'} position<input className="w-full" type="range" min="0" max="1" step=".01" value={room[key]} onChange={e=>editRoom({[key]:+e.target.value})}/></label>)}
          </div>
          <p className="my-2">Swap position in house</p><div className="grid grid-cols-3 gap-1">{[...rooms].filter(r=>ROOMS.some(x=>x.id===r.id)&&r.planX==null&&r.planZ==null).sort((a,b)=>a.slot!-b.slot!).map(r=><button key={r.id} className={r.id===roomId?primary:button} onClick={()=>setDimensions(old=>({...old,[r.id]:{...old[r.id],slot:room.slot},[roomId]:{...old[roomId],slot:r.slot}}))}>{r.label}</button>)}</div>
          <label className="block">Room name <input className={field} maxLength={45} value={room.label} onChange={e=>editRoom({label:e.target.value})}/></label>
          <label>Room type <select className={field} value={room.kind} onChange={e=>editRoom({kind:e.target.value})}>{ROOMS.map(r=><option value={r.kind} key={r.id}>{r.label}</option>)}</select></label>
          <div className="grid grid-cols-3 gap-2"><NumberInput label="Furniture X ft" min={-3} max={3} step={.5} value={room.furnX??0} onChange={furnX=>editRoom({furnX})}/><NumberInput label="Furniture Z ft" min={-3} max={3} step={.5} value={room.furnZ??0} onChange={furnZ=>editRoom({furnZ})}/><NumberInput label="Rotation °" min={-180} max={180} step={15} value={room.furnAngle??0} onChange={furnAngle=>editRoom({furnAngle})}/></div>
          {templates.map((t,i)=><button className={button} key={i} onClick={()=>editRoom(t)}>Apply {t.label}</button>)}
          <button className={button+' mt-2'} onClick={()=>download(new Blob([JSON.stringify(room)],{type:'application/json'}),'room.json')}>Export room template</button>
          </details></section>
        <section className={panel}>
          <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-ink">Choose surface</h3><button className="text-xs font-medium text-brand" onClick={clearSurface}>Reset surface</button></div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">{SURFACES.map(s=><button key={s.id} className={s.id===surface?primary:button} aria-pressed={s.id===surface} onClick={()=>{setSurface(s.id);setBefore(false);if(s.id!=='ceiling')setRoof(false);if(s.id==='ceiling'){setHouse(false);setView('interior')}}}>{s.label}</button>)}</div>
          <div className="mt-3 grid grid-cols-2 gap-2"><button className={finish.mode==='tile'?primary:button} onClick={()=>update({mode:'tile',productId:finish.productId||products[0]?.id||''})}>Tiles / stone</button><button className={finish.mode==='paint'?primary:button} onClick={()=>update({mode:'paint'})}>Paint / colour</button></div>
          {finish.mode==='paint'?<div className="mt-3">
            <div className="grid grid-cols-5 gap-2">{palette.map(c=><button key={c} aria-label={'Paint '+c} aria-pressed={c===finish.color} className={'aspect-square max-h-12 rounded-full border-2 '+(c===finish.color?'border-brand ring-2 ring-brand/30':'border-border')} style={{background:c}} onClick={()=>update({color:c})}/>)}</div>
            <label className="mt-3 flex items-center gap-2 text-xs font-medium text-ink-muted">Custom colour<input aria-label="Custom paint colour" type="color" value={finish.color} onChange={e=>update({color:e.target.value})} className="h-9 w-14 rounded border border-border"/> <span>{finish.color}</span></label>
          </div>:<div className="mt-3 flex flex-col gap-2">
            <input aria-label="Search catalogue" className={field} placeholder="Search tiles, marble, brand…" value={query} onChange={e=>setQuery(e.target.value)}/>
            <select aria-label="Filter category" className={field} value={category} onChange={e=>setCategory(e.target.value)}><option value="">All catalogue categories</option>{categories.map(c=><option key={c} value={c}>{c.replaceAll('-',' ')}</option>)}</select>
            {filtered.length?<div className="grid max-h-64 grid-cols-3 gap-2 overflow-auto sm:grid-cols-4 xl:grid-cols-3">{filtered.map(p=><button type="button" key={p.id} aria-pressed={p.id===finish.productId} onClick={()=>update({mode:'tile',productId:p.id,face:undefined,gloss:p.studio?.finish==='Gloss'?.84:p.studio?.finish==='Satin'?.45:.18,layout:finish.layout==='basket'||finish.layout==='herringbone'?'straight':finish.layout})} className={'rounded-lg border-2 p-1 text-left '+(p.id===finish.productId?'border-brand bg-brand/5':'border-border')}><img loading="lazy" src={p.texture} alt={p.name} className="aspect-square w-full rounded object-cover"/><span className="mt-1 line-clamp-2 text-[11px] font-semibold text-ink">{p.name}</span><span className="block truncate text-[10px] text-ink-muted">{p.tileSizeMm?p.tileSizeMm.width+' × '+p.tileSizeMm.height+' mm':'Size not set'}</span></button>)}</div>:<p className="rounded-lg bg-app-bg p-3 text-xs text-ink-muted">{products.length?'No matching tile design.':'Ask the store to add flat product textures in the catalogue.'}</p>}
            <p className="text-xs font-semibold text-ink">{selected?.name??'Select a product'}</p>{selected?.studio&&<><p className="text-xs">{selected.studio.finish} · {selected.studio.thickness} mm · {selected.studio.use} · {selected.studio.stock??'—'} boxes available</p>
<div className="flex gap-1">{[selected.texture,...selected.studio.faces].map((url,i)=><button key={i} className={button} onClick={()=>update({face:i?url:undefined})}><img src={url} alt={'Face '+(i+1)} className="size-9"/></button>)}</div></>}
{selected?.texture&&<ARPreview src={finish.face||selected.texture} width={widthMm} height={heightMm} surfaceWidth={sw} surfaceHeight={sh}/>}
<select aria-label="Accent area" className={field} value={finish.zone??'full'} onChange={e=>update({zone:e.target.value})}>{['full','half','skirting','band','border'].map(z=><option key={z} value={z}>Accent · {z==='full'?'None':z}</option>)}</select>
<select aria-label="Second tile" className={field} value={finish.accent??''} onChange={e=>update({accent:e.target.value})}><option value="">Use paint for accent / checker</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
{!finish.accent&&<label className="text-xs">Accent paint <input type="color" value={finish.color} onChange={e=>update({color:e.target.value})}/></label>}
            {selected&&!selected.tileSizeMm&&<p className="text-xs text-ink-muted">Preview assumes 600 × 600 mm. Enter actual tile dimensions in the calculator.</p>}
            <div className="grid grid-cols-2 gap-1.5">{(['straight','staggered','diagonal','herringbone','checker','basket','chevron','bookmatch'] as const).map(x=><button key={x} className={finish.layout===x?primary:button} disabled={(x==='herringbone'||x==='basket')&&!herringboneAllowed} onClick={()=>update({layout:x})}>{x[0].toUpperCase()+x.slice(1)}</button>)}</div>
            {!herringboneAllowed&&<p className="text-[11px] text-ink-muted">Herringbone requires a rectangular tile with a 2:1, 3:1 or 4:1 ratio.</p>}
            <button className={button} onClick={()=>update({rotation:(finish.rotation+90)%360})}>Rotate tile · {finish.rotation}°</button>
            <label className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">Grout colour <input type="color" value={finish.grout} onChange={e=>update({grout:e.target.value})} className="h-8 w-12"/></label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">Grout width · {finish.groutMm} mm<input type="range" min={0} max={8} step={.5} value={finish.groutMm} onChange={e=>update({groutMm:Number(e.target.value)})} className="accent-brand"/></label>
          </div>}
          <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-ink-muted">Finish · {finish.gloss<.35?'Matte':finish.gloss<.7?'Satin':'Glossy'}<input type="range" min={0} max={.93} step={.05} value={finish.gloss} onChange={e=>update({gloss:Number(e.target.value)})} className="accent-brand"/></label>
          {surface!=='floor'&&surface!=='ceiling'&&<button className={button+' mt-3 w-full'} onClick={applyWalls}>Apply to all walls</button>}
        </section>
        {finish.mode==='tile'&&<section className={panel}>
          <h3 className="text-sm font-bold text-ink">Tile calculator</h3><p className="mb-3 text-xs text-ink-muted">Estimated quantity for {room.label.toLowerCase()} · {SURFACES.find(s=>s.id===surface)?.label.toLowerCase()}. Enter pack size from the tile box.</p>
          <div className="grid grid-cols-2 gap-2">
            <NumberInput label="Tile width (mm)" value={widthMm} min={10} max={3000} onChange={setWidthMm}/><NumberInput label="Tile height (mm)" value={heightMm} min={10} max={3000} onChange={setHeightMm}/>
            <NumberInput label="Tiles per box" value={pack} min={1} max={200} onChange={n=>setPack(Math.round(n))}/><NumberInput label="Wastage (%)" value={waste} min={0} max={50} onChange={setWaste}/>
            <NumberInput label="Openings / deductions (sq ft)" value={deduction} min={0} max={sw*sh} step={.5} onChange={setDeduction}/><NumberInput label="Price per box (₹, optional)" value={price} min={0} max={100000} onChange={setPrice}/>
{['Labour ₹/sq ft','Adhesive kg/m²','Grout kg/m²','Transport ₹','₹ per 20 kg bag','Grout ₹/kg'].map((label,i)=><NumberInput key={label} label={label} min={0} max={100000} step={.1} value={rates[i]} onChange={v=>setRates(old=>old.map((n,j)=>j===i?v:n))}/>)}
</div>{openings(room,surface)>0&&<button className={button} onClick={()=>setDeduction(openings(room,surface))}>Deduct opening ({openings(room,surface).toFixed(2)} sq ft)</button>}
{mixed?<div className="mt-3 rounded-xl bg-app-bg p-3 text-xs">
  <strong>Approximate material split</strong>
  {splitItems.map(({product,part},index)=>{
    const size=product?.tileSizeMm
    const qty=product&&size&&estimate(part,size.width,size.height,index===0?pack:product.studio?.pack??4,waste,0,0,0,0,0,0,0)
    return <p key={index} className="my-2">{product?.name??(index?'Accent paint':'Primary tile')} · {part.toFixed(1)} sq ft {qty&&' · '+qty.tiles+' tiles / '+qty.boxes+' boxes'}</p>
  })}
  Assumes proportional openings and full repeats. Confirm cuts and pack sizes separately before ordering.</div>:<>
          {info&&<div className="mt-3 rounded-xl bg-brand-strong p-3 text-white"><div className="grid grid-cols-3 gap-2 text-center"><div><p className="text-xl font-bold">{info.area.toFixed(1)}</p><p className="text-[11px]">sq ft net</p></div><div><p className="text-xl font-bold">{info.tiles}</p><p className="text-[11px]">tiles</p></div><div><p className="text-xl font-bold">{info.boxes}</p><p className="text-[11px]">boxes</p></div></div>{info.total>0&&<p className="mt-2 border-t border-white/20 pt-2 text-center text-sm font-semibold">Estimated ₹{info.total.toLocaleString('en-IN')}</p>}</div>}
{info&&<><p className="my-2 text-xs">{info.bags} adhesive bags (20 kg) · {info.kg} kg grout · Zero rates excluded</p>
<button className={button} onClick={printQuote}>Print / Save PDF</button> <a className={button} target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent(quote)}>WhatsApp</a></>}
          <p className="mt-2 text-[11px] text-ink-muted">Approximate coverage including wastage; verify actual openings, cuts, pack coverage and price with the store.</p>
          <button className={primary+' mt-3 w-full'} disabled={(selected?.studio?.stock!=null&&selected.studio.stock<(info?.boxes??0))||!selected||!info||info.tiles===0} onClick={addSelection}>{quantity?'Add '+quantity+' '+selected!.unit+' to cart':'Add product to enquiry cart'}</button></>}
        </section>}
        <section className={panel}><h3 className="text-sm font-bold text-ink">Save your design</h3><p className="my-2 text-xs text-ink-muted">Room choices are saved on this device. Preview images are generated locally.</p><div className="grid grid-cols-2 gap-2"><button className={primary} disabled={!ready} onClick={()=>save()}>Save image</button><button className={button} disabled={!ready} onClick={()=>save(true)}>Share image</button><button className={button+' col-span-2'} onClick={clearRoom}>Reset room finishes</button></div></section><section className={panel}><p className="text-xs mb-2">Share this room with store admins. Photos stay on your device. Saving replaces the previous shared room.</p><button disabled={busy} className={button} onClick={()=>sync()}>Save with store</button>{savedRoom&&<><button className={button} onClick={()=>{editRoom(savedRoom.dimensions);setDesigns(old=>({...old,[roomId]:validatedDesigns({[roomId]:savedRoom.finishes},products)[roomId]??{}}))}}>Restore</button><button className={button} disabled={busy} onClick={()=>sync(true)}>Remove shared copy</button></>}</section>
      </div>
    </div>
    {error&&ready&&<div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">{error}<button className="ml-2 underline" onClick={()=>setError('')}>Dismiss</button></div>}
    {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-900">{notice}</p>}
  </main>
}
