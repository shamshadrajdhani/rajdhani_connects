'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Calculator, Minus, Plus, Search, Trash2, Loader2 } from 'lucide-react'
import { createStaffInvoiceAction } from '@/app/admin/staff-counter/actions'
import { createInvoiceAction } from '@/app/admin/(panel)/retail-actions'
import { computeInvoiceTotals, formatINR } from '@/lib/retail/money'
import { billingUnitsFor, computeLine, areaRateFor } from '@/lib/retail/units'
import { UNIT_LABELS, PAYMENT_METHOD_LABELS, type PaymentMethod, type PricingUnit, type RetailProduct } from '@/lib/retail/types'
import { matchQuickProduct, parseQuickBillItem } from '@/lib/voice/quick-bill'
import { speakHindi } from '@/lib/voice/use-speech'
import { VoiceButton } from './voice-button'

type Category = {id:number;name:string;hindiName:string|null;imageUrl:string|null}
type BillingLot = {id:number;productId:number;variantId:number|null;batchCode:string;shade:string|null;calibre:string|null;remainingQty:number;unit:PricingUnit}
type Line = {key:string;product:RetailProduct;quantity:string;unit:PricingUnit;lotId?:number|null}
const productKey=(p:RetailProduct)=>p.id+':'+(p.variantId??0)
const title=(p:RetailProduct)=>p.name
const lineKey=(p:RetailProduct,u:PricingUnit)=>productKey(p)+':'+u
const makeLine=(p:RetailProduct,quantity:number,unit:PricingUnit):Line=>({key:lineKey(p,unit),product:p,quantity:String(quantity),unit})
const qtyText=(n:number)=>String(Math.round(n*1000)/1000)

export function QuickBilling({products,categories,defaultTaxRatePct,defaultLoadingCharge=0,initialProductId,initialVariantId=null,initialQuantity=1,initialUnit=null,staffMode=false,lots=[]}:{
  products:RetailProduct[];categories:Category[];defaultTaxRatePct:number|null;defaultLoadingCharge?:number;initialProductId:number|null;initialVariantId?:number|null;initialQuantity?:number;initialUnit?:PricingUnit|null;staffMode?:boolean;lots?:BillingLot[]
}){
  const router=useRouter()
  const initial=products.filter(p=>p.id===initialProductId&&(initialVariantId===null||(p.variantId??0)===initialVariantId))
  const [loading,setLoading]=useState(String(defaultLoadingCharge))
  const [unloading,setUnloading]=useState('0')
  const [transport,setTransport]=useState('0')
  const charges={loading:Number(loading)||0,unloading:Number(unloading)||0,transport:Number(transport)||0}
  const validCharges=Object.values(charges).every(n=>Number.isFinite(n)&&n>=0&&n<=1_000_000)
  const [lines,setLines]=useState<Line[]>(()=>initial.length===1?[makeLine(initial[0],initialQuantity,initialUnit??initial[0].pricingUnit)]:[])
  const [search,setSearch]=useState(initial.length>1?initial[0].name:'')
  const [category,setCategory]=useState<number|null>(null)
  const [limit,setLimit]=useState(8)
  const [method,setMethod]=useState<PaymentMethod>('cash')
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [choice,setChoice]=useState<{products:RetailProduct[];quantity:number|null;unit:PricingUnit|null}|null>(null)
  const [saving,setSaving]=useState(false)
  const [uncertain,setUncertain]=useState(false)
  const key=useRef('')
  const posting=useRef(false)
  const locked=saving||uncertain
  const formatted=useMemo(()=>lines.map(line=>{
    const value=Number(line.quantity)
    const calc=computeLine(line.product,line.product.sellingPrice,value,line.unit)
    const taxRatePct=defaultTaxRatePct==null?0:line.product.taxRatePct||defaultTaxRatePct
    return {...line,calc,taxRatePct,error:!calc.ok?calc.reason:(calc.areaRate??line.product.sellingPrice)<=0?'पहले बिक्री भाव भरें':null}
  }),[lines,defaultTaxRatePct])
  const totals=computeInvoiceTotals({charges,lines:formatted.map(l=>({amountPaise:l.calc.ok?l.calc.amountPaise:0,taxRatePct:l.taxRatePct}))})
  const coverage=formatted.reduce((n,l)=>n+(l.calc.ok?l.calc.coverageSqft??0:0),0)
  const stockOver=formatted.some(l=>l.calc.ok&&formatted.filter(i=>productKey(i.product)===productKey(l.product)).reduce((sum,i)=>sum+(i.calc.ok?i.calc.pricingQty:0),0)>l.product.stockQty+1e-9)
  const canPost=validCharges&&lines.length>0&&lines.length<=120&&formatted.every(l=>!l.error)&&!stockOver&&totals.totalPaise>0
  const filtered=useMemo(()=>{
    const available=category==null?products:products.filter(p=>p.categoryId===category)
    const q=search.trim().toLowerCase()
    if(!q)return available
    const exact=available.filter(p=>[p.name,p.hindiName,p.aliases,p.brand,p.variantLabel].filter(Boolean).some(s=>s!.toLowerCase().includes(q)))
    if(exact.length)return exact
    const hit=matchQuickProduct(q,available)
    return hit.product?[hit.product]:hit.candidates
  },[products,category,search])

  function add(items:{product:RetailProduct;quantity:number;unit:PricingUnit}[]){
    if(locked||posting.current)return
    for(const item of items){
      const result=computeLine(item.product,item.product.sellingPrice,item.quantity,item.unit)
      if(!result.ok){setError(item.product.name+': '+result.reason);speakHindi(result.reason);return}
      if(item.product.sellingPrice<=0){setError(item.product.name+': पहले भाव भरें');return}
    }
    setError('');setChoice(null)
    setLines(prev=>{
      let next=[...prev]
      for(const item of items){
        const k=lineKey(item.product,item.unit)
        const current=next.find(l=>l.key===k)
        next=current?next.map(l=>l.key===k?{...l,quantity:qtyText((Number(l.quantity)||0)+item.quantity)}:l):[makeLine(item.product,item.quantity,item.unit),...next]
      }
      return next
    })
    const text=items.map(i=>i.quantity+' '+UNIT_LABELS[i.unit].hi+' '+title(i.product)).join(', ')+' जोड़ दिया'
    setMessage(text);speakHindi(text)
  }
  function change(k:string,qty:string,unit?:PricingUnit){
    if(locked)return
    setLines(prev=>{
      const old=prev.find(l=>l.key===k)
      if(!old)return prev
      const nextUnit=unit??old.unit
      const nextKey=lineKey(old.product,nextUnit)
      const existing=prev.find(l=>l.key===nextKey&&l.key!==k)
      return existing?prev.filter(l=>l.key!==k).map(l=>l.key===nextKey?{...l,quantity:qtyText((Number(l.quantity)||0)+(Number(qty)||0))}:l):prev.map(l=>l.key===k?{...l,key:nextKey,quantity:qty,unit:nextUnit}:l)
    })
  }
  function voice(text:string){
    if(locked)return
    setMessage('');setError('');setChoice(null)
    const normalized=text.trim().toLowerCase()
    if(/^(पिछला हटाओ|पिछला हटा दो|remove last|last item remove)$/.test(normalized)){
      setLines(prev=>prev.slice(1));return
    }
    if(/^(बिल बनाओ|बिल बना दो|फाइनल बिल|final bill|make bill)$/.test(normalized)){
      speakHindi('कुल '+formatINR(totals.totalPaise/100)+'। पैसे मिलने पर नीचे बिल बनाएं दबाएं।');return
    }
    const phrases=text.split(/\s+(?:और|and)\s+|[,;।\n]+/i).map(s=>s.trim()).filter(Boolean)
    const results=phrases.map(s=>parseQuickBillItem(s,products))
    if(results.length&&results.every(r=>r.kind==='add')){
      add(results.flatMap(r=>r.kind==='add'?[r]:[]));return
    }
    if(results.length===1&&results[0].kind==='choose'){
      const r=results[0];setChoice({products:r.candidates,quantity:r.quantity,unit:r.unit})
      setMessage(r.quantity==null?'सामान चुनें, फिर मात्रा डालें':'सही सामान चुनें');speakHindi(r.quantity==null?'सही सामान और मात्रा चुनें':'सही सामान चुनें');return
    }
    const msg=results.length>1?'पूरा वाक्य नहीं समझा। एक-एक सामान बोलें, अभी कुछ नहीं जोड़ा गया।':results[0]?.kind==='unknown'?results[0].message:'नाम और मात्रा बोलें'
    setError(msg);speakHindi(msg)
  }
  async function post(){
    if(posting.current||!canPost)return
    posting.current=true;setSaving(true);setError('')
    key.current ||= crypto.randomUUID()
    try{
      const result=await (staffMode?createStaffInvoiceAction:createInvoiceAction)({
        idempotencyKey:key.current,customerId:null,customerName:null,customerMobile:null,
        items:lines.map(l=>({productId:l.product.id,variantId:l.product.variantId??null,quantity:Number(l.quantity),unit:l.unit,lotId:l.lotId??null})),
        discount:null,charges,received:totals.totalPaise/100,paymentMethod:method,notes:null,expectedTotalPaise:totals.totalPaise,source:'direct',sourceProjectId:null
      })
      if(!result.ok){setError(result.error);setUncertain(false);key.current='';speakHindi(result.error);return}
      setUncertain(true)
      speakHindi('बिल बन गया '+String(result.invoiceNumber))
      router.push((staffMode?'/admin/staff-counter/receipt/':'/admin/bills/')+String(result.id))
    }catch{
      setUncertain(true);setError('इंटरनेट की समस्या। इसी बिल को फिर दबाएं — दो बार बिल नहीं बनेगा।')
    }finally{posting.current=false;setSaving(false)}
  }
  return <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 pb-4">
    <header className="flex items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-lux-ink text-white"><Calculator className="size-7"/></span>
      <div><h1 className="text-2xl font-extrabold text-lux-ink">बिल बनाएं</h1><p className="text-sm text-lux-muted">बोलें या सामान चुनें</p></div>
    </header>
    {!locked&&<VoiceButton primary onTranscript={voice} label="सामान बोलें" hint="जैसे: 4 बॉक्स ग्लॉसी पार्किंग टाइल" />}
    {message&&<p role="status" className="rounded-2xl bg-lux-green-soft p-3 font-bold text-lux-green">{message}</p>}
    {error&&<p role="alert" className="rounded-2xl bg-lux-rose-soft p-3 font-bold text-lux-rose">{error}</p>}
    {choice&&!locked&&<section className="rounded-2xl border border-lux-gold bg-lux-card p-3">
      <h2 className="mb-2 font-bold text-lux-ink">कौन सा सामान?</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{choice.products.map(p=><button key={productKey(p)} type="button" className="min-h-16 rounded-xl border border-lux-line p-2 text-left font-bold" onClick={()=>add([{product:p,quantity:choice.quantity??1,unit:choice.unit??p.pricingUnit}])}>{p.imageUrl&&<img src={p.imageUrl} alt="" className="mb-1 aspect-video w-full rounded-lg object-cover"/>}{title(p)}<span className="block text-sm text-lux-muted">{formatINR(areaRateFor(p,p.sellingPrice)??p.sellingPrice)} / {areaRateFor(p,p.sellingPrice)!=null?'sq ft':UNIT_LABELS[p.pricingUnit].short}</span></button>)}</div>
      <button className="mt-2 min-h-11 px-3 font-bold text-lux-muted" onClick={()=>setChoice(null)}>बंद करें</button>
    </section>}
    <section className="rounded-3xl bg-lux-ink p-4 text-white">
      <p className="text-sm font-semibold text-white/70">कुल पैसे</p><div className="flex flex-wrap items-end justify-between gap-2"><p className="text-4xl font-black tabular-nums">{formatINR(totals.totalPaise/100)}</p><p className="text-sm font-bold">{coverage>0?qtyText(coverage)+' वर्ग फुट':''}</p></div>
      {totals.taxPaise>0&&<p className="mt-1 text-sm text-white/80">GST {formatINR(totals.taxPaise/100)} शामिल</p>}
      {stockOver&&<p className="mt-2 rounded-lg bg-white/15 p-2 text-sm font-bold">स्टॉक कम है — मात्रा ठीक करें।</p>}
    </section>
    {lines.length>0&&<section className="space-y-2">{formatted.map(l=><article key={l.key} className="rounded-2xl border border-lux-line bg-lux-card p-3">
      <div className="flex items-start gap-3">
        {l.product.imageUrl&&<img src={l.product.imageUrl} alt="" className="size-12 rounded-xl object-cover"/>}
        <div className="min-w-0 flex-1"><h2 className="font-extrabold text-lux-ink">{title(l.product)}</h2><p className="text-sm text-lux-muted">{formatINR(l.calc.ok?(l.calc.areaRate??l.product.sellingPrice):l.product.sellingPrice)} / {l.calc.ok&&l.calc.areaRate!=null?'वर्ग फुट':UNIT_LABELS[l.product.pricingUnit].hi}{l.calc.ok&&l.calc.coverageSqft!=null?' · '+qtyText(l.calc.coverageSqft)+' sq ft':''}{l.calc.ok&&l.calc.pieces!=null?' · '+qtyText(l.calc.pieces)+' नग':''}</p></div>
        <b className="shrink-0 text-lg text-lux-ink">{formatINR(l.calc.ok?l.calc.amountPaise/100:0)}</b>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button disabled={locked} aria-label="मात्रा घटाएं" className="flex size-11 items-center justify-center rounded-xl bg-lux-canvas" onClick={()=>change(l.key,qtyText(Math.max(0.001,(Number(l.quantity)||1)-1)))}><Minus className="size-5"/></button>
        <input disabled={locked} aria-label={title(l.product)+' मात्रा'} value={l.quantity} inputMode="decimal" onChange={e=>change(l.key,e.target.value)} className="min-h-11 w-20 rounded-xl border border-lux-line bg-lux-card text-center text-xl font-bold"/>
        <button disabled={locked} aria-label="मात्रा बढ़ाएं" className="flex size-11 items-center justify-center rounded-xl bg-lux-canvas" onClick={()=>change(l.key,qtyText((Number(l.quantity)||0)+1))}><Plus className="size-5"/></button>
        <select disabled={locked} aria-label="इकाई" value={l.unit} onChange={e=>change(l.key,l.quantity,e.target.value as PricingUnit)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-lux-line bg-lux-card px-2 font-semibold">{Array.from(new Set([...billingUnitsFor(l.product),l.unit])).map(u=><option key={u} value={u}>{UNIT_LABELS[u].hi}</option>)}</select>
        <button disabled={locked} aria-label={title(l.product)+' हटाएं'} className="flex size-11 shrink-0 items-center justify-center rounded-xl text-lux-rose" onClick={()=>setLines(prev=>prev.filter(i=>i.key!==l.key))}><Trash2 className="size-5"/></button>
      </div>{lots.some(b=>Number(b.productId)===l.product.id&&Number(b.variantId??0)===Number(l.product.variantId??0))&&<select aria-label="बैच या स्लैब" disabled={locked} value={l.lotId??''} onChange={e=>setLines(prev=>prev.map(row=>row.key===l.key?{...row,lotId:e.target.value?Number(e.target.value):null}:row))} className="mt-2 min-h-11 w-full rounded-xl border border-lux-line bg-lux-card px-2 text-sm font-bold"><option value="">बैच / स्लैब अपने आप चुनें</option>{lots.filter(b=>Number(b.productId)===l.product.id&&Number(b.variantId??0)===Number(l.product.variantId??0)).map(b=><option key={b.id} value={b.id}>{[b.batchCode,b.shade,b.calibre].filter(Boolean).join(' · ')} — {b.remainingQty} {UNIT_LABELS[b.unit].hi}</option>)}</select>}{l.error&&<p className="mt-2 text-sm font-bold text-lux-rose">{l.error}</p>}
    </article>)}</section>}
    {lines.length>0&&<section className="rounded-2xl border border-lux-line bg-lux-card p-3"><p className="font-extrabold mb-2">अलग खर्च (₹)</p><div className="grid grid-cols-3 gap-2">{([{label:'लोडिंग',value:loading,set:setLoading},{label:'ट्रांसपोर्ट',value:transport,set:setTransport},{label:'उतराई',value:unloading,set:setUnloading}]).map(c=><label key={c.label} className="text-sm font-bold">{c.label}<input type="number" min="0" max="1000000" step="0.01" inputMode="decimal" disabled={locked} value={c.value} onChange={e=>c.set(e.target.value)} className="mt-1 min-h-12 w-full rounded-xl border border-lux-line px-2 text-base"/></label>)}</div>{!validCharges&&<p className="text-lux-rose">खर्च की राशि ठीक करें</p>}</section>}
    {!locked&&<section className="space-y-3">
      <label className="flex min-h-14 items-center gap-2 rounded-full border border-lux-line bg-lux-card px-4"><Search className="size-5 text-lux-muted"/><input value={search} onChange={e=>{setSearch(e.target.value);setLimit(8)}} placeholder="नाम या कोड खोजें" aria-label="सामान खोजें" className="w-full bg-transparent text-base outline-none"/></label>
      <div className="flex gap-2 overflow-x-auto pb-1">{[{id:null,name:'सभी',hindiName:null},...categories].map(c=><button key={c.id??'all'} onClick={()=>{setCategory(c.id);setLimit(8)}} aria-pressed={category===c.id} className={'min-h-11 shrink-0 rounded-full px-4 font-bold '+(category===c.id?'bg-lux-ink text-white':'border border-lux-line bg-lux-card text-lux-ink')}>{c.hindiName||c.name}</button>)}</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{filtered.slice(0,limit).map(p=><button key={productKey(p)} onClick={()=>add([{product:p,quantity:1,unit:p.pricingUnit}])} className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-lux-line bg-lux-card text-left">
        <div className="aspect-[4/3] w-full bg-lux-canvas">{p.imageUrl?<img src={p.imageUrl} alt="" className="size-full object-cover"/>:<div className="flex size-full items-center justify-center text-3xl font-black text-lux-muted">{p.name.slice(0,2)}</div>}</div>
        <div className="flex w-full flex-1 flex-col gap-1 p-3"><span className="line-clamp-2 text-sm font-bold text-lux-ink">{title(p)}</span><span className="text-sm font-extrabold text-lux-ink">{formatINR(areaRateFor(p,p.sellingPrice)??p.sellingPrice)} / {areaRateFor(p,p.sellingPrice)!=null?'sq ft':UNIT_LABELS[p.pricingUnit].short}</span><span className="mt-auto flex min-h-9 items-center justify-center gap-1 rounded-xl bg-lux-gold-soft font-bold text-lux-ink"><Plus className="size-4"/> जोड़ें</span></div>
      </button>)}</div>
      {!filtered.length&&<p className="p-4 text-center text-lux-muted">कोई सामान नहीं मिला</p>}
      {filtered.length>limit&&<button onClick={()=>setLimit(n=>n+8)} className="min-h-12 w-full rounded-xl border border-lux-line font-bold">और सामान देखें</button>}
    </section>}
    {lines.length>0&&<section className="sticky bottom-2 z-20 rounded-2xl border border-lux-line bg-lux-card p-3 shadow-xl">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {(['cash','upi','card','bank','other'] as PaymentMethod[]).map(m=><button key={m} disabled={locked} aria-pressed={method===m} onClick={()=>setMethod(m)} className={'min-h-10 rounded-full px-3 text-sm font-bold '+(method===m?'bg-lux-ink text-white':'border border-lux-line text-lux-ink')}>{PAYMENT_METHOD_LABELS[m]}</button>)}
      </div>
      <button disabled={saving||!canPost} onClick={post} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-lux-ink px-3 text-lg font-extrabold text-white disabled:opacity-50">{saving?<Loader2 className="size-5 animate-spin"/>:null}{saving?'बिल बन रहा है…':uncertain?'इसी बिल को फिर भेजें':PAYMENT_METHOD_LABELS[method]+' मिला · '+formatINR(totals.totalPaise/100)+' · बिल बनाएं'}</button>
    </section>}
    {!staffMode&&<Link href="/admin/billing?detail=1" className="text-center text-sm text-lux-muted underline">ग्राहक का उधार / विस्तृत बिल</Link>}
  </div>
}
