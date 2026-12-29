'use client'
import {useRef,useState} from 'react'
import type {Room} from './data.mjs'
import {overlaps} from './project.mjs'
const FT=.3048
export function HousePlan({rooms,selected,onSelect,onMove}:{rooms:Room[];selected:string;onSelect:(id:string)=>void;onMove:(id:string,p:Partial<Room>)=>void}){
 const [floor,setFloor]=useState(0),[draft,setDraft]=useState<Room|null>(null),[msg,setMsg]=useState('')
 const board=useRef<HTMLDivElement>(null),drag=useRef<{r:Room;dx:number;dz:number}|null>(null),pending=useRef<Room|null>(null)
 const extent=Math.min(200,Math.max(65,...rooms.map(r=>Math.max(r.x/FT+r.width/2,r.z/FT+r.depth/2)+5)))
 function pt(e:React.PointerEvent){const b=board.current!.getBoundingClientRect();return [(e.clientX-b.left)*extent/b.width,(e.clientY-b.top)*extent/b.height]}
 function move(r:Room,x:number,z:number,level=floor){return {...r,x:Math.max(r.width/2,Math.min(extent-r.width/2,Math.round(x*2)/2))*FT,z:Math.max(r.depth/2,Math.min(extent-r.depth/2,Math.round(z*2)/2))*FT,level}}
 function commit(r:Room){if(rooms.some(x=>x.id!==r.id&&overlaps(x,r))){setMsg('Rooms overlap. Try a clear spot.');return}onMove(r.id,{planX:r.x/FT,planZ:r.z/FT,level:r.level});setMsg('')}
 const active=rooms.find(r=>r.id===selected)
 return <section className="rounded-2xl border border-border bg-white p-3"><h3 className="font-bold">Floor plan editor</h3><p className="text-xs text-ink-muted">Drag rooms on a half-foot grid and arrange up to three storeys.</p>
 <div className="my-2 flex flex-wrap gap-1">{[0,1,2].map(n=><button key={n} onClick={()=>setFloor(n)} className={'rounded border px-2 py-1 text-xs '+(floor===n?'bg-brand-strong text-white':'')}>{n?'Floor '+n:'Ground'}</button>)}{active&&<button className="rounded border px-2 py-1 text-xs" onClick={()=>commit(move(active,active.x/FT,active.z/FT))}>Move selected to this floor</button>}</div>
 <div ref={board} className="relative aspect-square touch-none overflow-hidden rounded-xl border bg-slate-50" style={{backgroundImage:'linear-gradient(#dae1e5 1px, transparent 1px),linear-gradient(90deg,#dae1e5 1px,transparent 1px)',backgroundSize:500/extent+'% '+500/extent+'%'}}
 onPointerMove={e=>{if(!drag.current)return;const [x,z]=pt(e),v=drag.current;pending.current=move(v.r,x-v.dx,z-v.dz);setDraft(pending.current)}}
 onPointerUp={()=>{if(pending.current)commit(pending.current);pending.current=null;drag.current=null;setDraft(null)}} onPointerCancel={()=>{pending.current=null;drag.current=null;setDraft(null)}}>
 {rooms.filter(r=>(r.level??0)===floor).map(original=>{const r=draft?.id===original.id?draft:original;return <button key={r.id} onClick={()=>onSelect(r.id)} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);const [x,z]=pt(e);drag.current={r:original,dx:x-original.x/FT,dz:z-original.z/FT};onSelect(r.id)}} className={'absolute overflow-hidden border-2 px-1 text-[10px] font-semibold '+(r.id===selected?'border-brand bg-brand-strong text-white':'border-slate-400 bg-white')} style={{left:(r.x/FT-r.width/2)/extent*100+'%',top:(r.z/FT-r.depth/2)/extent*100+'%',width:r.width/extent*100+'%',height:r.depth/extent*100+'%',clipPath:r.shape==='L'?'polygon(0 0,100% 0,100% 60%,60% 60%,60% 100%,0 100%)':undefined}}>{r.label}</button>})}
 </div>
 {active&&<div className="mt-2 flex gap-1">{[[-1,0,'←'],[1,0,'→'],[0,-1,'↑'],[0,1,'↓']].map(([x,z,label])=><button key={label} onClick={()=>commit(move(active,active.x/FT+Number(x)*.5,active.z/FT+Number(z)*.5,active.level??0))} className="rounded border px-3 py-1">{label}</button>)}</div>}
 <p role="status" className="text-xs">{msg||'Grid lines every 5 ft. Verify measurements on site.'}</p></section>
}