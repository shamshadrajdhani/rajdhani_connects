'use client'
import {useMemo,useState} from 'react'
import type {Room,Designs} from './data.mjs'
import type {Product} from '@/lib/types'
import {projectQuote} from './project.mjs'
export function ProjectQuote({rooms,designs,products,waste,rates}:{rooms:Room[];designs:Designs;products:Product[];waste:number;rates:number[]}){
 const [name,setName]=useState(''),[customer,setCustomer]=useState('')
 const q=useMemo(()=>projectQuote(rooms,designs,products,waste,rates),[rooms,designs,products,waste,rates])
 const money=(v:number)=>'₹'+v.toLocaleString('en-IN',{maximumFractionDigits:2})
 const info=['Tiled area '+q.tiled.toFixed(1)+' sq ft','Paint accent '+q.paint.toFixed(1)+' sq ft (unpriced)',q.bags+' adhesive bags (20kg), '+q.kg+' kg grout','Material '+money(q.material),'Estimated known total '+money(q.total),...q.missing,'Verify dimensions, cuts, stock, tax and rates.']
 const title='Rajdhani Connects | Project estimate'
 function print(){
  const w=window.open('','_blank');if(!w)return
  const doc=w.document;doc.title=title
  const style=doc.createElement('style');style.textContent='body{font:14px system-ui;color:#172a34;margin:40px}h1{color:#24423a}table{border-collapse:collapse;width:100%;margin:24px 0}th,td{text-align:left;padding:12px;border-bottom:1px solid #cbd5d0}th{background:#e9f1ed}';doc.head.append(style)
  const add=(tag:string,t:string,parent:HTMLElement=doc.body)=>{const el=doc.createElement(tag);el.textContent=t;parent.append(el)}
  add('h1',title);add('p',name+' · '+customer+' · '+new Date().toLocaleDateString('en-IN'))
  const table=doc.createElement('table');doc.body.append(table);let row=table.insertRow()
  for(const s of ['Material','Sq ft','Tiles','Boxes','Amount'])add('th',s,row)
  for(const item of q.items){row=table.insertRow();for(const s of [item.name,item.area.toFixed(1),item.tiles??'—',item.boxes??'—',item.cost==null?'Pending':money(item.cost)])add('td',String(s),row)}
  for(const line of info)add('p',line)
  w.print()
 }
 const message=[title,name,customer,...q.items.map(i=>i.name+' · '+i.area.toFixed(1)+' sq ft · '+(i.boxes??'—')+' boxes · '+(i.cost==null?'Pending':money(i.cost))),...info].join('\n')
 return <section className="rounded-2xl border border-border bg-white p-3"><h3 className="font-bold">Whole project quotation</h3><p className="text-xs text-ink-muted">Combines all tiled rooms and accents using catalogue pack sizes and prices.</p><div className="my-2 grid grid-cols-2 gap-2"><input className="min-w-0 rounded-lg border p-2 text-xs" placeholder="Project name" value={name} onChange={e=>setName(e.target.value)}/><input className="min-w-0 rounded-lg border p-2 text-xs" placeholder="Customer" value={customer} onChange={e=>setCustomer(e.target.value)}/></div>
 {q.items.map(i=><div key={i.id} className="border-b py-2 text-xs"><strong>{i.name}</strong><p>{i.area.toFixed(1)} sq ft · {i.tiles??'—'} tiles · {i.boxes??'—'} boxes · {i.cost==null?'Pending':money(i.cost)}</p></div>)}
 {q.items.length>0&&<><div className="my-2 rounded-xl bg-brand-strong p-3 text-white"><p className="text-xs">Estimated known total</p><p className="text-xl font-bold">{money(q.total)}</p><p className="text-xs">{q.bags} bags · {q.kg} kg grout · {q.paint.toFixed(1)} sq ft unpriced paint</p></div>{q.missing.map(m=><p key={m} className="text-xs text-amber-800">{m}</p>)}<div className="flex gap-2"><button className="rounded border p-2 text-xs" onClick={print}>Print / Save PDF</button><a className="rounded border p-2 text-xs" href={'https://wa.me/?text='+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">WhatsApp</a></div></>}</section>
}