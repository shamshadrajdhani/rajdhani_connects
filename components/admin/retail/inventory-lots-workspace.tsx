
'use client'
import { useRef,useState } from 'react'
import { useRouter } from 'next/navigation'
import { assignLotAction,recordLossAction,releaseLotAction } from '@/app/admin/(panel)/inventory/lots/actions'
import { UNIT_LABELS,type PricingUnit } from '@/lib/retail/types'
import { formatINR } from '@/lib/retail/money'
import { slabQuantity } from '@/lib/retail/lots'
import type { InventoryRow } from '@/lib/server/retail-products'
type Lot={id:number;productId:number;variantId:number|null;name:string;kind:string;batchCode:string;shade:string|null;calibre:string|null;slabLengthFt:number|null;slabWidthFt:number|null;quantity:number;remainingQty:number;unit:PricingUnit}
type Loss={id:number;name:string;reason:string;origin:string;quantity:number;unit:PricingUnit;lossAmount:number;note:string|null;createdAt:string;batchCode:string|null}
const keyOf=(r:InventoryRow)=>r.productId+':'+(r.variantId??0)
const reasons={broken:'टूटा हुआ',defective:'खराब',cut_loss:'कटाई में नुकसान',other:'अन्य'} as const
const inputClass='min-h-12 w-full rounded-xl border border-lux-line bg-lux-card px-3 text-base'
const labelClass='flex flex-col gap-1 text-sm font-bold text-lux-ink'
export function InventoryLotsWorkspace({inventory,lots,losses}:{inventory:InventoryRow[];lots:Lot[];losses:Loss[]}){
  const router=useRouter()
  const [mode,setMode]=useState<'assign'|'loss'|'release'>('assign'),[selected,setSelected]=useState(''),[kind,setKind]=useState<'tile_batch'|'marble_slab'>('tile_batch')
  const [batch,setBatch]=useState(''),[shade,setShade]=useState(''),[calibre,setCalibre]=useState(''),[qty,setQty]=useState(''),[length,setLength]=useState(''),[width,setWidth]=useState(''),[lotId,setLotId]=useState('0'),[reason,setReason]=useState<keyof typeof reasons>('broken'),[note,setNote]=useState('')
  const [search,setSearch]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false)
  const locked=busy||uncertain
  const pending=useRef<string>(''),submitting=useRef(false)
  const target=inventory.find(r=>keyOf(r)===selected)
  const targetLots=lots.filter(l=>target&&l.productId===target.productId&&l.variantId===target.variantId&&l.remainingQty>0)
  const tracked=targetLots.reduce((n,l)=>n+Number(l.remainingQty),0)
  const free=Math.max(0,Math.round(((target?.stockQty??0)-tracked)*1000)/1000)
  const unit=target?UNIT_LABELS[target.pricingUnit].hi:''
  let slabPreview:number|null=null
  if(kind==='marble_slab'&&target&&Number(length)>0&&Number(width)>0){try{slabPreview=slabQuantity(Number(length),Number(width),target.pricingUnit)}catch{/* server validates */}}
  async function save(){
    if(submitting.current||!target)return
    submitting.current=true;setBusy(true);setError('');setMessage('')
    pending.current ||= crypto.randomUUID()
    const common={productId:target.productId,variantId:target.variantId??0,idempotencyKey:pending.current}
    try{
      const result=mode==='assign'?await assignLotAction({...common,kind,batchCode:batch,shade,calibre,quantity:qty||undefined,lengthFt:length||undefined,widthFt:width||undefined,note}):mode==='loss'?await recordLossAction({...common,lotId,quantity:qty,reason,note}):await releaseLotAction({...common,lotId,quantity:qty,note})
      if(!result.ok){setError(result.error);pending.current='';setUncertain(false);return}
      pending.current='';setUncertain(false);setMessage(mode==='assign'?'बैच/स्लैब दर्ज हो गया':mode==='loss'?'खराब माल स्टॉक से घट गया':'माल अब बिना बैच के उपलब्ध है');setQty('');setBatch('');setNote('');setLength('');setWidth('');setLotId('0');router.refresh()
    }catch{setUncertain(true);setError('नेटवर्क की समस्या। इसी जानकारी को फिर भेजें — दो बार दर्ज नहीं होगा।')}
    finally{submitting.current=false;setBusy(false)}
  }
  const visible=lots.filter(l=>[l.name,l.batchCode,l.shade,l.calibre].filter(Boolean).some(v=>v!.toLowerCase().includes(search.toLowerCase())))
  return <>
    <section className="rounded-3xl border border-lux-line bg-lux-card p-4">
      <div className="grid grid-cols-3 gap-2 mb-4">{([{v:'assign',label:'बैच जोड़ें'},{v:'loss',label:'खराब माल'},{v:'release',label:'बैच ठीक करें'}] as const).map(m=><button type="button" key={m.v} aria-pressed={mode===m.v} disabled={locked} onClick={()=>{setMode(m.v);setError('');setMessage('');setLotId('0')}} className={'min-h-12 rounded-2xl font-bold text-sm p-2 '+(mode===m.v?'bg-lux-ink text-white':'bg-lux-canvas text-lux-ink')}>{m.label}</button>)}</div>
      <div className="space-y-3">
        <label className={labelClass}>सामान<select disabled={locked} value={selected} onChange={e=>{setSelected(e.target.value);setLotId('0')}} className={inputClass}><option value="">सामान चुनें</option>{inventory.map(p=><option key={keyOf(p)} value={keyOf(p)}>{p.name}{p.variantLabel?' — '+p.variantLabel:''}</option>)}</select></label>
        {target&&<p className="rounded-xl bg-lux-canvas p-3 text-sm font-bold">कुल {target.stockQty} {unit} · बिना बैच {free} {unit}</p>}
        {mode==='assign'?<>
          <label className={labelClass}>किस प्रकार का माल?<select disabled={locked} className={inputClass} value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option value="tile_batch">टाइल का बैच / शेड</option><option value="marble_slab">मार्बल का एक स्लैब</option></select></label>
          <label className={labelClass}>{kind==='marble_slab'?'स्लैब नंबर':'बैच नंबर'}<input disabled={locked} value={batch} onChange={e=>setBatch(e.target.value)} className={inputClass} maxLength={80} placeholder="जैसे B-101"/></label>
          <div className="grid grid-cols-2 gap-2"><label className={labelClass}>शेड / रंग<input disabled={locked} value={shade} onChange={e=>setShade(e.target.value)} className={inputClass} placeholder="A1"/></label><label className={labelClass}>कैलिबर (यदि हो)<input disabled={locked} value={calibre} onChange={e=>setCalibre(e.target.value)} className={inputClass} placeholder="C2"/></label></div>
          {kind==='marble_slab'?<><div className="grid grid-cols-2 gap-2"><label className={labelClass}>लंबाई (फुट)<input disabled={locked} value={length} onChange={e=>setLength(e.target.value)} inputMode="decimal" className={inputClass}/></label><label className={labelClass}>चौड़ाई (फुट)<input disabled={locked} value={width} onChange={e=>setWidth(e.target.value)} inputMode="decimal" className={inputClass}/></label></div>{slabPreview!==null&&<p className="font-bold">{slabPreview} {unit} · {(Number(length)*Number(width)).toFixed(2)} वर्ग फुट</p>}</>:<label className={labelClass}>मात्रा ({unit})<input disabled={locked} value={qty} onChange={e=>setQty(e.target.value)} inputMode="decimal" className={inputClass}/></label>}
          <p className="text-sm text-lux-muted">पहले से प्राप्त स्टॉक में से बैच दर्ज होगा। कुल स्टॉक दोबारा नहीं बढ़ेगा।</p>
        </>:<>
          <label className={labelClass}>बैच<select disabled={locked} value={lotId} onChange={e=>setLotId(e.target.value)} className={inputClass}><option value="0">{mode==='loss'?'बिना बैच वाला माल':'बैच चुनें'}</option>{targetLots.map(l=><option key={l.id} value={l.id}>{l.batchCode} {l.shade?'· '+l.shade:''} ({l.remainingQty} {unit})</option>)}</select></label>
          <label className={labelClass}>मात्रा ({unit})<input disabled={locked} value={qty} onChange={e=>setQty(e.target.value)} inputMode="decimal" className={inputClass}/></label>
          {mode==='loss'?<label className={labelClass}>वजह<select disabled={locked} className={inputClass} value={reason} onChange={e=>setReason(e.target.value as typeof reason)}>{Object.entries(reasons).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></label>:<p className="text-sm text-lux-muted">यह माल बैच से हटाकर सामान्य स्टॉक में रखेगा। कुल स्टॉक नहीं घटेगा।</p>}
        </>}
        <label className={labelClass}>नोट {mode==='release'?'(जरूरी)':'(यदि हो)'}<input disabled={locked} className={inputClass} value={note} maxLength={255} onChange={e=>setNote(e.target.value)}/></label>
        <button disabled={busy||!target} onClick={save} type="button" className="min-h-14 w-full rounded-2xl bg-lux-ink text-lg font-extrabold text-white disabled:opacity-45">{busy?'दर्ज हो रहा है…':mode==='assign'?'बैच दर्ज करें':mode==='loss'?'खराब माल घटाएं':'बैच से हटाएं'}</button>
        {message&&<p role="status" className="rounded-xl bg-lux-green-soft p-3 font-bold text-lux-green">{message}</p>}
        {error&&<p role="alert" className="rounded-xl bg-lux-rose-soft p-3 font-bold text-lux-rose">{error}</p>}
      </div>
    </section>
    <section><h2 className="mb-2 text-lg font-extrabold">बैच / स्लैब सूची</h2><input value={search} onChange={e=>setSearch(e.target.value)} className={inputClass} placeholder="नाम, बैच या शेड खोजें"/><div className="mt-2 grid gap-2 sm:grid-cols-2">{visible.map(l=><article key={l.id} className="rounded-2xl border border-lux-line bg-lux-card p-3"><h3 className="font-extrabold">{l.name}</h3><p className="font-bold text-lux-ink">{l.batchCode} {l.shade?'· शेड '+l.shade:''}</p><p className="text-sm text-lux-muted">{l.kind==='marble_slab'?l.slabLengthFt+' × '+l.slabWidthFt+' फुट':l.calibre?'कैलिबर '+l.calibre:'टाइल बैच'}</p><p className="mt-2 font-bold">{l.remainingQty} / {l.quantity} {UNIT_LABELS[l.unit]?.hi??l.unit} बाकी</p></article>)}</div>{!visible.length&&<p className="p-4 text-center text-lux-muted">कोई बैच नहीं</p>}</section>
    <section><h2 className="mb-2 text-lg font-extrabold">खराब माल का हिसाब (हाल के 100)</h2><div className="space-y-2">{losses.map(l=><article key={l.id} className="flex items-center justify-between gap-3 rounded-2xl border border-lux-line bg-lux-card p-3"><div><h3 className="font-extrabold">{l.name}</h3><p className="text-sm text-lux-muted">{reasons[l.reason as keyof typeof reasons]??l.reason} · {l.quantity} {UNIT_LABELS[l.unit]?.hi??l.unit} {l.batchCode?'· '+l.batchCode:''} {l.origin==='customer_return'?'· ग्राहक से वापस':''}</p>{l.note&&<p className="text-xs text-lux-muted">{l.note}</p>}</div><strong className="text-lux-rose">{formatINR(l.lossAmount)}</strong></article>)}</div>{!losses.length&&<p className="p-4 text-center text-lux-muted">कोई नुकसान दर्ज नहीं है</p>}</section>
  </>
}

