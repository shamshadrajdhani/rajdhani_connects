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
import { ProductGallery } from './product-gallery'
import { RoomWizard, type WizardResult } from './room-wizard'
import { StudioSheet, sheetInset, type SheetSize } from './studio-sheet'
import { useFullscreen } from './use-fullscreen'
import { Armchair, Blocks, DoorOpen, Droplets, Grid2x2, Layers, Maximize2, Minimize2, Minus, Plus, Redo2, RotateCcw, Ruler, Save, Settings2, SplitSquareHorizontal, Undo2, WandSparkles, type LucideIcon } from 'lucide-react'
function download(blob:Blob,name:string){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const button = 'min-h-12 rounded-xl border border-border bg-white px-3 py-2.5 text-[13px] font-semibold text-ink transition hover:bg-app-bg disabled:opacity-40'
const primary = 'min-h-12 rounded-xl bg-brand-strong px-3 py-2.5 text-[13px] font-semibold text-white disabled:opacity-40'
const field = 'min-h-12 min-w-0 w-full rounded-xl border border-border bg-white px-3 py-2 text-base text-ink'
const panel = 'border-t border-border pt-4 first:border-0 first:pt-0'
const tool = 'flex size-12 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/15 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white'
const palette = ['#f4f1ea','#e6e0d5','#c7b9a8','#a1a5a3','#657b78','#394f66','#baa28d','#90614a','#3f423e','#24272a']
type Tab='rooms'|'surfaces'|'tiles'|'colours'|'layouts'|'measure'|'settings'
const TABS:{id:Tab;label:string;icon:LucideIcon}[]=[{id:'rooms',label:'Rooms',icon:DoorOpen},{id:'surfaces',label:'Surfaces',icon:Layers},{id:'tiles',label:'Tiles',icon:Grid2x2},{id:'colours',label:'Colours',icon:Droplets},{id:'layouts',label:'Layouts',icon:Blocks},{id:'measure',label:'Measure',icon:Ruler},{id:'settings',label:'Settings',icon:Settings2}]
type Quality='auto'|'fast'|'balanced'|'high'
const ENGINE_QUALITY={fast:'lite',balanced:'balanced',high:'ultra'} as const
type Snapshot={designs:Designs;dimensions:Dimensions}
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
  const [tab,setTab]=useState<Tab>('rooms'),[sheet,setSheet]=useState<SheetSize>('closed'),[wizard,setWizard]=useState(false)
  const root=useRef<HTMLElement>(null)
  const {active:fullscreen,toggle:toggleFullscreen}=useFullscreen(root)
  const [tourLength,setTourLength]=useState(12),[tourScope,setTourScope]=useState('room')
  const [night,setNight]=useState(false),[quality,setQuality]=useState<Quality>('auto'),[autoQuality,setAutoQuality]=useState<'fast'|'balanced'|'high'>('balanced'),[filming,setFilming]=useState(false)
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
  const [ready,setReady]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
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
  const latest=useRef({rooms,designs,products,roomId,house,view,before,roof,furniture,lighting,surface})
  useEffect(()=>{latest.current={rooms,designs,products,roomId,house,view,before,roof,furniture,lighting,surface}},[rooms,designs,products,roomId,house,view,before,roof,furniture,lighting,surface])
  useEffect(()=>{
    setLoadedKey('')
    try{const raw=JSON.parse(localStorage.getItem(storageKey)??'{}');setDesigns(validatedDesigns(raw.designs,products));setDimensions(raw.dimensions&&typeof raw.dimensions==='object'?raw.dimensions:{});}catch{setDesigns({});setDimensions({})}
    setLoadedKey(storageKey)
    // Catalogue changes are handled by the renderer; restore only when contractor changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[storageKey])
  // Undo history. Changes within 400 ms, such as one slider drag, count as one step.
  const past=useRef<Snapshot[]>([]),future=useRef<Snapshot[]>([]),settled=useRef<Snapshot|null>(null),timer=useRef(0)
  const [,refreshHistory]=useState(0)
  useEffect(()=>{
    if(loadedKey!==storageKey){settled.current=null;past.current=[];future.current=[];return}
    const now={designs,dimensions}
    if(!settled.current){settled.current=now;return}
    if(settled.current.designs===designs&&settled.current.dimensions===dimensions)return
    timer.current=window.setTimeout(()=>commitHistory(now),400)
    return()=>window.clearTimeout(timer.current)
  },[designs,dimensions,loadedKey,storageKey])
  function commitHistory(now:Snapshot){if(!settled.current||(settled.current.designs===now.designs&&settled.current.dimensions===now.dimensions))return;past.current=[...past.current.slice(-39),settled.current];future.current=[];settled.current=now;refreshHistory(n=>n+1)}
  function travel(from:typeof past,to:typeof past){
    window.clearTimeout(timer.current);commitHistory({designs,dimensions})
    const next=from.current.at(-1);if(!next||!settled.current)return
    from.current=from.current.slice(0,-1);to.current=[...to.current,settled.current];settled.current=next
    setDesigns(next.designs);setDimensions(next.dimensions);setBefore(false);refreshHistory(n=>n+1)
  }
  const unsaved=settled.current!=null&&(settled.current.designs!==designs||settled.current.dimensions!==dimensions)
  useEffect(()=>{if(loadedKey===storageKey)try{localStorage.setItem(storageKey,JSON.stringify({designs,dimensions}))}catch{}},[storageKey,loadedKey,designs,dimensions])
  useEffect(()=>{
    let cancelled=false
    setReady(false);setError('')
    if(!host.current)return
    import('./room-engine.mjs').then(({createRoomEngine})=>{
      if(cancelled||!host.current)return
      const instance=createRoomEngine(host.current,{select:(id,s)=>{if(latest.current.house)setHouse(false);setRoomId(id);setSurface(s);setBefore(false);setNotice('');if(!latest.current.house){setTab(t=>t==='colours'||t==='layouts'?t:'tiles');setSheet(x=>x==='closed'?'half':x)}},error:setError})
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
  const drawn=ENGINE_QUALITY[quality==='auto'?autoQuality:quality]
  useEffect(()=>{if(ready)engine.current?.style(drawn,night)},[drawn,night,ready,rooms])
  // Auto starts from the phone's reported power, then steps down if frames are slow.
  useEffect(()=>{
    if(!ready||quality!=='auto')return
    const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory??4
    setAutoQuality(memory<=2||navigator.hardwareConcurrency<=2?'fast':'balanced')
    let frames=0,started=0,id=0
    const count=(t:number)=>{started||=t;frames++;if(t-started<2500)id=requestAnimationFrame(count);else if(!document.hidden&&frames/((t-started)/1000)<20)setAutoQuality('fast')}
    const wait=window.setTimeout(()=>{id=requestAnimationFrame(count)},1500)
    return()=>{window.clearTimeout(wait);cancelAnimationFrame(id)}
  },[ready,quality])
  useEffect(()=>{if(!notice)return;const id=window.setTimeout(()=>setNotice(''),6000);return()=>window.clearTimeout(id)},[notice])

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
  function finishWizard(r:WizardResult){
    setWizard(false)
    if(rooms.length>=18){setNotice('You already have 18 rooms.');return}
    const id='room-'+Date.now().toString(36),planX=Math.max(0,...rooms.filter(x=>!x.level).map(x=>x.x/.3048+x.width/2))+r.width/2+1
    if(planX>200-r.width/2){setNotice('No space. Move existing rooms or use another floor.');return}
    movePlan(id,{label:r.label,kind:r.kind,width:r.width,depth:r.depth,height:r.height,shape:r.shape,door:r.door,window:r.window,planX,planZ:r.depth/2+1,level:0})
    const floor=r.floorProductId?{floor:tileFinish('floor',r.floorProductId)}:{}
    const walls=Object.fromEntries((['front','back','left','right'] as const).map(w=>[w,r.wallProductId?tileFinish(w,r.wallProductId):{...finishFor(w),color:r.wallColor}]))
    setDesigns(old=>({...old,[id]:{...floor,...walls}}));setRoomId(id);setSurface('floor');setHouse(false);setBefore(false);setSheet('closed');setNotice(r.label+' is ready. Tap any wall or floor to change it.')
  }
  function tileFinish(target:Surface,productId:string,base?:Finish):Finish{
    const p=products.find(x=>x.id===productId),current=base??finishFor(target)
    return {...current,mode:'tile',productId,face:undefined,gloss:p?.studio?.finish==='Gloss'?.84:p?.studio?.finish==='Satin'?.45:.18,layout:current.layout==='basket'||current.layout==='herringbone'?'straight':current.layout}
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

  const openTab=(id:Tab)=>{if(tab===id&&sheet!=='closed')setSheet('closed');else{setTab(id);setSheet(s=>s==='closed'?'half':s)}}
  const surfaceLabel=SURFACES.find(x=>x.id===surface)?.label
  const sectionTitle='text-[15px] font-bold text-ink'
  return <main ref={root} data-fullscreen={fullscreen||undefined} className={(fullscreen?'fixed inset-0 z-[100] h-dvh ':'relative h-full ')+'flex min-h-0 flex-col bg-[#161d22]'}>
    <h2 className="sr-only">3D Room Studio</h2>
    <div role="toolbar" aria-label="Studio" className="flex min-h-14 shrink-0 items-center gap-0.5 bg-[#161d22] px-1.5 pt-[max(0px,var(--studio-top,0px))]" style={fullscreen?{['--studio-top' as string]:'env(safe-area-inset-top)'}:undefined}>
      <button className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left text-white focus-visible:outline-2 focus-visible:outline-white" onClick={()=>openTab('rooms')} aria-label={'Room: '+(house?'Whole house':room.label)}><DoorOpen className="size-5 shrink-0" aria-hidden="true"/><span className="truncate text-[15px] font-bold">{house?'Whole house':room.label}</span></button>
      <button className={tool} aria-label="Undo" disabled={!past.current.length&&!unsaved} onClick={()=>travel(past,future)}><Undo2 className="size-6"/></button>
      <button className={tool} aria-label="Redo" disabled={!future.current.length} onClick={()=>travel(future,past)}><Redo2 className="size-6"/></button>
      <button className={tool} aria-label={fullscreen?'Exit full screen':'Full screen'} aria-pressed={fullscreen} onClick={toggleFullscreen}>{fullscreen?<Minimize2 className="size-6"/>:<Maximize2 className="size-6"/>}</button>
      <button className={tool} aria-label="Save image" disabled={!ready} onClick={()=>save()}><Save className="size-6"/></button>
    </div>
    <div className="relative min-h-0 flex-1 overflow-hidden bg-[#e4e5e2] lg:flex">
      <div className="absolute inset-x-0 top-0 lg:relative lg:!bottom-0 lg:flex-1" style={{bottom:sheetInset(sheet)}}>
        <div ref={host} className="absolute inset-0 touch-none"/>
        {!ready&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#e4e5e2] p-5 text-center text-sm text-[#253331]"><p>{error||'Preparing your 3D room…'}</p>{error&&<button className={button} onClick={()=>setForce(x=>x+1)}>Retry 3D</button>}</div>}
        {ready&&<>
          <button className="absolute left-2 top-2 min-h-11 rounded-full bg-white/95 px-4 text-[13px] font-bold text-ink shadow" onClick={()=>openTab('surfaces')}>{before?'Original':surfaceLabel}</button>
          <div className="absolute right-2 top-2 flex flex-col gap-2">
            <button className="flex size-12 items-center justify-center rounded-full bg-white/95 text-ink shadow aria-pressed:bg-brand-strong aria-pressed:text-white" aria-label="Before and after" aria-pressed={before} onClick={()=>setBefore(v=>!v)}><SplitSquareHorizontal className="size-6"/></button>
            <button className="flex size-12 items-center justify-center rounded-full bg-white/95 text-ink shadow disabled:opacity-50" aria-label={view==='interior'?'View from outside':'Go inside room'} disabled={house} onClick={()=>{setView(view==='interior'?'orbit':'interior');setRoof(false)}}><DoorOpen className="size-6"/></button>
            <button className="flex size-12 items-center justify-center rounded-full bg-white/95 text-ink shadow" aria-label="Reset camera" onClick={()=>engine.current?.setView(roomId,house,view)}><RotateCcw className="size-5"/></button>
          </div>
          <div className="absolute bottom-2 right-2 flex gap-2">
            <button aria-label="Zoom out" className="flex size-12 items-center justify-center rounded-full bg-white/95 text-ink shadow" onClick={()=>engine.current?.zoom(1.18)}><Minus className="size-6"/></button>
            <button aria-label="Zoom in" className="flex size-12 items-center justify-center rounded-full bg-white/95 text-ink shadow" onClick={()=>engine.current?.zoom(.85)}><Plus className="size-6"/></button>
          </div>
          {!house&&view==='interior'&&<div className="absolute bottom-2 left-2 grid grid-cols-3 gap-1" role="group" aria-label="Walkthrough controls">{([['Left',0,-1,'←'],['Forward',1,0,'↑'],['Right',0,1,'→'],['Back',-1,0,'↓']] as const).map(([label,f,r,sign])=><button key={label} aria-label={'Move '+label.toLowerCase()} className={'size-12 rounded-full bg-white/95 text-lg font-bold text-ink shadow '+(label==='Back'?'col-start-2':'')} onClick={()=>engine.current?.move(f,r)}>{sign}</button>)}</div>}
          {filming&&<button className="absolute left-1/2 top-2 min-h-12 -translate-x-1/2 rounded-full bg-red-600 px-5 text-sm font-bold text-white" onClick={()=>engine.current?.cancelFilm()}>Stop & save</button>}
        </>}
        <div className="pointer-events-none absolute inset-x-16 top-2 flex flex-col items-center gap-2">
          {error&&ready&&<div role="alert" className="pointer-events-auto rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900 shadow">{error}<button className="ml-2 min-h-11 underline" onClick={()=>setError('')}>Dismiss</button></div>}
          {notice&&<p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-center text-[13px] font-semibold text-emerald-900 shadow">{notice}</p>}
        </div>
      </div>
      <StudioSheet size={sheet} title={TABS.find(t=>t.id===tab)!.label} onSize={setSheet}>
        {tab==='rooms'&&<>
          <button className={primary+' flex w-full items-center justify-center gap-2 text-[15px]'} onClick={()=>setWizard(true)}><WandSparkles className="size-5" aria-hidden="true"/>Build a room in 5 steps</button>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button aria-pressed={house} className={house?primary:button} onClick={()=>{setHouse(!house);setRoof(false);setBefore(false)}}>Whole house</button>
            {rooms.map(r=><button key={r.id} type="button" aria-pressed={r.id===roomId&&!house} className={(r.id===roomId&&!house?'border-brand bg-brand/10 text-brand-strong':'border-border bg-white text-ink')+' min-h-14 rounded-xl border px-3 py-2 text-left'} onClick={()=>selectRoom(r.id)}><span className="block text-[13px] font-semibold">{r.label}</span><span className="block text-[12px] text-ink-muted">{r.width} × {r.depth} ft</span></button>)}
          </div>
          <div className="flex flex-wrap gap-2"><button className={button} disabled={rooms.length>=18} onClick={addRoom}>+ Add custom room</button>{roomId.startsWith('room-')&&<button className={button} onClick={()=>{setDimensions(old=>{const next={...old};delete next[roomId];return next});clearRoom();selectRoom('living')}}>Remove custom room locally</button>}</div>
          <HousePlan rooms={rooms} selected={roomId} onSelect={selectRoom} onMove={movePlan}/>
          <section className={panel+' flex flex-col gap-3 text-[13px]'}>
          <label className="block">Room name <input className={field} maxLength={45} value={room.label} onChange={e=>editRoom({label:e.target.value})}/></label>
          <label>Room type <select className={field} value={room.kind} onChange={e=>editRoom({kind:e.target.value})}>{ROOMS.map(r=><option value={r.kind} key={r.id}>{r.label}</option>)}</select></label>
          <p className="my-2">Swap position in house</p><div className="grid grid-cols-3 gap-1">{[...rooms].filter(r=>ROOMS.some(x=>x.id===r.id)&&r.planX==null&&r.planZ==null).sort((a,b)=>a.slot!-b.slot!).map(r=><button key={r.id} className={r.id===roomId?primary:button} onClick={()=>setDimensions(old=>({...old,[r.id]:{...old[r.id],slot:room.slot},[roomId]:{...old[roomId],slot:r.slot}}))}>{r.label}</button>)}</div>
          </section>
        </>}
        {tab==='surfaces'&&<>
          <p className="text-[13px] text-ink-muted">You can also tap a wall or the floor in the room.</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">{SURFACES.map(s=><button key={s.id} className={s.id===surface?primary:button} aria-pressed={s.id===surface} onClick={()=>{setSurface(s.id);setBefore(false);if(s.id!=='ceiling')setRoof(false);if(s.id==='ceiling'){setHouse(false);setView('interior')}}}>{s.label}</button>)}</div>
          <button className={button+' w-full'} onClick={clearSurface}>Reset surface</button>
          {surface!=='floor'&&surface!=='ceiling'&&<button className={button+' w-full'} onClick={applyWalls}>Apply to all walls</button>}
          <button className={button+' w-full'} onClick={clearRoom}>Reset room finishes</button>
        </>}
        {(tab==='tiles'||tab==='colours')&&<div className="grid grid-cols-2 gap-2"><button className={finish.mode==='tile'?primary:button} onClick={()=>{setTab('tiles');update(tileFinish(surface,finish.productId||products[0]?.id||'',finish))}}>Tiles / stone</button><button className={finish.mode==='paint'?primary:button} onClick={()=>{setTab('colours');update({mode:'paint'})}}>Paint / colour</button></div>}
        {tab==='tiles'&&<>
          <ProductGallery products={products} value={finish.mode==='tile'?finish.productId:''} storageKey={'rc_studio_tiles_v1_'+profile.id} onPick={id=>update(tileFinish(surface,id,finish))}/>
          {surface!=='floor'&&surface!=='ceiling'&&<button className={button+' w-full'} onClick={applyWalls}>Apply to all walls</button>}
            <p className="text-xs font-semibold text-ink">{selected?.name??'Select a product'}</p>{selected?.studio&&<><p className="text-xs">{selected.studio.finish} · {selected.studio.thickness} mm · {selected.studio.use} · {selected.studio.stock??'—'} boxes available</p>
<div className="flex gap-1">{[selected.texture,...selected.studio.faces].map((url,i)=><button key={i} className={button} onClick={()=>update({face:i?url:undefined})}><img src={url} alt={'Face '+(i+1)} className="size-9"/></button>)}</div></>}
{selected?.texture&&<ARPreview src={finish.face||selected.texture} width={widthMm} height={heightMm} surfaceWidth={sw} surfaceHeight={sh}/>}
            {selected&&!selected.tileSizeMm&&<p className="text-xs text-ink-muted">Preview assumes 600 × 600 mm. Enter actual tile dimensions in the calculator.</p>}
        </>}
        {tab==='colours'&&<>
            <div className="grid grid-cols-5 gap-2">{palette.map(c=><button key={c} aria-label={'Paint '+c} aria-pressed={c===finish.color} className={'aspect-square max-h-12 rounded-full border-2 '+(c===finish.color?'border-brand ring-2 ring-brand/30':'border-border')} style={{background:c}} onClick={()=>update({color:c})}/>)}</div>
            <label className="mt-3 flex items-center gap-2 text-xs font-medium text-ink-muted">Custom colour<input aria-label="Custom paint colour" type="color" value={finish.color} onChange={e=>update({color:e.target.value})} className="h-9 w-14 rounded border border-border"/> <span>{finish.color}</span></label>
          <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-ink-muted">Finish · {finish.gloss<.35?'Matte':finish.gloss<.7?'Satin':'Glossy'}<input type="range" min={0} max={.93} step={.05} value={finish.gloss} onChange={e=>update({gloss:Number(e.target.value)})} className="accent-brand"/></label>
          {surface!=='floor'&&surface!=='ceiling'&&<button className={button+' w-full'} onClick={applyWalls}>Apply to all walls</button>}
        </>}
        {tab==='layouts'&&(finish.mode!=='tile'?<p className="text-sm text-ink-muted">Choose a tile first, then pick how it is laid.</p>:<>
            <div className="grid grid-cols-2 gap-1.5">{(['straight','staggered','diagonal','herringbone','checker','basket','chevron','bookmatch'] as const).map(x=><button key={x} className={finish.layout===x?primary:button} disabled={(x==='herringbone'||x==='basket')&&!herringboneAllowed} onClick={()=>update({layout:x})}>{x[0].toUpperCase()+x.slice(1)}</button>)}</div>
            {!herringboneAllowed&&<p className="text-[11px] text-ink-muted">Herringbone requires a rectangular tile with a 2:1, 3:1 or 4:1 ratio.</p>}
            <button className={button} onClick={()=>update({rotation:(finish.rotation+90)%360})}>Rotate tile · {finish.rotation}°</button>
            <label className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">Grout colour <input type="color" value={finish.grout} onChange={e=>update({grout:e.target.value})} className="h-8 w-12"/></label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">Grout width · {finish.groutMm} mm<input type="range" min={0} max={8} step={.5} value={finish.groutMm} onChange={e=>update({groutMm:Number(e.target.value)})} className="accent-brand"/></label>
          <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-ink-muted">Finish · {finish.gloss<.35?'Matte':finish.gloss<.7?'Satin':'Glossy'}<input type="range" min={0} max={.93} step={.05} value={finish.gloss} onChange={e=>update({gloss:Number(e.target.value)})} className="accent-brand"/></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">Design area
<select aria-label="Accent area" className={field} value={finish.zone??'full'} onChange={e=>update({zone:e.target.value})}>{['full','half','skirting','band','border'].map(z=><option key={z} value={z}>Accent · {z==='full'?'None':z}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-ink">Second tile
<select aria-label="Second tile" className={field} value={finish.accent??''} onChange={e=>update({accent:e.target.value})}><option value="">Use paint for accent / checker</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
{!finish.accent&&<label className="text-xs">Accent paint <input type="color" value={finish.color} onChange={e=>update({color:e.target.value})}/></label>}
        </>)}
        {tab==='measure'&&<>
          <section className={panel}>
          <h3 className="text-sm font-bold text-ink">Room measurements</h3><p className="mb-2 text-xs text-ink-muted">Enter your actual dimensions in feet.</p>
          <div className="grid grid-cols-3 gap-2"><NumberInput label="Width (ft)" min={8} max={40} step={.5} value={room.width} onChange={n=>changeDimension('width',n)}/><NumberInput label="Depth (ft)" min={8} max={40} step={.5} value={room.depth} onChange={n=>changeDimension('depth',n)}/><NumberInput label="Height (ft)" min={8} max={16} step={.5} value={room.height} onChange={n=>changeDimension('height',n)}/></div>
          <details className="mt-3 text-[13px]"><summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Shape, door, window & steps</summary>
          <div className="mt-3 grid grid-cols-2 gap-2">
          <button className={button} onClick={()=>editRoom({shape:room.shape==='L'?'rectangle':'L'})}>{room.shape==='L'?'L-shaped':'Rectangle'} · Change</button>
          <button className={room.steps?primary:button} onClick={()=>editRoom({steps:!room.steps})}>Steps</button>
          <NumberInput label="Door width (ft)" min={2} max={4} step={.1} value={room.door!} onChange={door=>editRoom({door})}/>
          <NumberInput label="Window width (ft)" min={1} max={7} step={.1} value={room.window!} onChange={v=>editRoom({window:v})}/>
          {(['doorPos','windowPos'] as const).map((key,i)=><label key={key}>{i?'Window':'Door'} position<input className="w-full" type="range" min="0" max="1" step=".01" value={room[key]} onChange={e=>editRoom({[key]:+e.target.value})}/></label>)}
          </div>
          </details></section>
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
          <ProjectQuote rooms={rooms} designs={designs} products={products} waste={waste} rates={rates}/>
        </>}
        {tab==='settings'&&<>
          <section className={panel}><h3 className={sectionTitle}>Picture quality</h3><div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Render quality">{(['auto','fast','balanced','high'] as const).map(q=><button key={q} aria-pressed={quality===q} className={(quality===q?primary:button)+' px-1 capitalize'} onClick={()=>setQuality(q)}>{q}</button>)}</div>{quality==='auto'&&<p className="mt-2 text-xs text-ink-muted">Using {autoQuality} for this phone.</p>}</section>
          <section className={panel}><h3 className={sectionTitle}>Room view</h3><div className="mt-2 grid grid-cols-2 gap-2">
            <button className={furniture?primary:button} disabled={!ready} aria-pressed={furniture} onClick={()=>setFurniture(v=>!v)}><Armchair className="mr-1 inline size-5" aria-hidden="true"/>Furniture {furniture?'on':'off'}</button>
            <button className={roof?primary:button} disabled={!ready||(!house&&view==='orbit')} aria-pressed={roof} onClick={()=>setRoof(v=>!v)}>Roof {roof?'on':'off'}</button>
            <button className={button} onClick={()=>setNight(!night)}>{night?'☾ Night':'☀ Day'}</button>
          </div><label className="mt-3 flex min-h-12 items-center gap-3 text-[13px]">Lighting<input aria-label="Room lighting" type="range" min={0} max={1} step={.05} value={lighting} onChange={e=>setLighting(Number(e.target.value))} className="flex-1 accent-brand"/></label>
          <details className="text-[13px]"><summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Move furniture & templates</summary><div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2"><NumberInput label="Furniture X ft" min={-3} max={3} step={.5} value={room.furnX??0} onChange={furnX=>editRoom({furnX})}/><NumberInput label="Furniture Z ft" min={-3} max={3} step={.5} value={room.furnZ??0} onChange={furnZ=>editRoom({furnZ})}/><NumberInput label="Rotation °" min={-180} max={180} step={15} value={room.furnAngle??0} onChange={furnAngle=>editRoom({furnAngle})}/></div>
          {templates.map((t,i)=><button className={button} key={i} onClick={()=>editRoom(t)}>Apply {t.label}</button>)}
          <button className={button+' mt-2'} onClick={()=>download(new Blob([JSON.stringify(room)],{type:'application/json'}),'room.json')}>Export room template</button>
          </div></details></section>
          <section className={panel}><h3 className={sectionTitle}>Video tour</h3><div className="mt-2 grid grid-cols-2 gap-2"><select aria-label="Tour scope" className={field} value={tourScope} onChange={e=>setTourScope(e.target.value)}><option value="room">Current room</option><option value="project">Every room</option></select><select aria-label="Seconds per room" className={field} value={tourLength} onChange={e=>setTourLength(+e.target.value)}>{[8,12,20].map(n=><option key={n} value={n}>{n}s per room</option>)}</select></div><button className={button+' mt-2 w-full'} disabled={!ready||filming} onClick={record}>{filming?'Recording…':'Record tour'}</button></section>
          <section className={panel}><h3 className="text-sm font-bold text-ink">Save your design</h3><p className="my-2 text-xs text-ink-muted">Room choices are saved on this device. Preview images are generated locally.</p><div className="grid grid-cols-2 gap-2"><button className={primary} disabled={!ready} onClick={()=>save()}>Save image</button><button className={button} disabled={!ready} onClick={()=>save(true)}>Share image</button></div></section><section className={panel}><p className="text-xs mb-2">Share this room with store admins. Photos stay on your device. Saving replaces the previous shared room.</p><button disabled={busy} className={button} onClick={()=>sync()}>Save with store</button>{savedRoom&&<><button className={button} onClick={()=>{editRoom(savedRoom.dimensions);setDesigns(old=>({...old,[roomId]:validatedDesigns({[roomId]:savedRoom.finishes},products)[roomId]??{}}))}}>Restore</button><button className={button} disabled={busy} onClick={()=>sync(true)}>Remove shared copy</button></>}</section>
        </>}
      </StudioSheet>
    </div>
    <nav aria-label="Studio tools" className="no-scrollbar flex shrink-0 overflow-x-auto border-t border-border bg-white" style={fullscreen?{paddingBottom:'env(safe-area-inset-bottom)'}:undefined}>
      {TABS.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={tab===id&&sheet!=='closed'} onClick={()=>openTab(id)} className="flex min-h-[60px] min-w-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink-muted aria-pressed:bg-lavender aria-pressed:text-brand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"><Icon className="size-6" aria-hidden="true"/>{label}</button>)}
    </nav>
    {wizard&&<RoomWizard products={products} onCancel={()=>setWizard(false)} onDone={finishWizard}/>}
  </main>
}
