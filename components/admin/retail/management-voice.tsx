'use client'
import { useState } from 'react'
import { useFormStatus } from 'react-dom'
import { VoiceButton } from './voice-button'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS } from '@/lib/retail/types'
import { EXPENSE_CATEGORIES,parseManagementVoice,type ManagementVoiceDraft,type VoiceSupplier,type VoiceProduct } from '@/lib/voice/management'

const field='min-h-12 w-full rounded-xl border border-lux-line px-3 py-2 bg-lux-card'
const button='min-h-12 rounded-xl bg-lux-violet-strong px-4 py-2 font-bold text-white disabled:opacity-50'
function Submit({valid}:{valid:boolean}){const {pending}=useFormStatus();return <button type="submit" className={button} disabled={!valid||pending}>{pending?'सुरक्षित हो रहा है…':'जाँच लिया — पक्का करें'}</button>}
export function ManagementVoice({suppliers,products,action,initialKey}:{suppliers:VoiceSupplier[];products:VoiceProduct[];action:(data:FormData)=>Promise<void>;initialKey:string}){
 const [heard,setHeard]=useState('')
 const [draft,setDraft]=useState<ManagementVoiceDraft|null>(null)
 const [key,setKey]=useState(initialKey)
 const [error,setError]=useState('')
 const update=(name:keyof ManagementVoiceDraft,value:string)=>setDraft(d=>d?{...d,[name]:value}:null)
 const review=(text:string)=>{
  setHeard(text)
  setDraft(parseManagementVoice(text,suppliers,products))
  setKey(crypto.randomUUID())
  setError(parseManagementVoice(text,suppliers,products)?'':'एक बार में खरीद या खर्च बोलें।')
 }
 const chosen=products.find(p=>p.id+':'+(p.variantId??0)+':'+p.pricingUnit===draft?.productKey)
 const purchase=draft?.kind==='purchase'
 const total=Number(draft?.quantity||0)*Number(draft?.rate||0)
 const valid=!!draft&&!!draft.method&&(purchase
  ? !!chosen&&!!draft.supplierId&&draft.damaged!==''&&draft.paid!==''&&Number(draft.quantity)>0&&Number(draft.rate)>0&&Number(draft.damaged)>=0&&Number(draft.damaged)<=Number(draft.quantity)&&Number(draft.paid)>=0&&Number(draft.paid)<=total
  : !!draft.category&&Number(draft.amount)>0)
 return <section className="rounded-[24px] border border-lux-line bg-lux-card p-4 grid gap-3">
  <h2 className="text-xl font-extrabold">बोलकर खरीद या खर्च जोड़ें</h2>
  <VoiceButton onTranscript={review} review label="बोलकर बताइए" hint="खर्च बिजली, राशि पाँच सौ, नकद"/>
  <p className="text-sm text-lux-muted">खरीद: सप्लायर शर्मा, सामान पार्किंग टाइल, मात्रा दस, भाव आठ सौ, भुगतान दो हजार, नकद।</p>
  <label className="sr-only" htmlFor="management-transcript">बोला गया वाक्य</label>
  <input id="management-transcript" value={heard} onChange={e=>{setHeard(e.target.value);setDraft(null)}} className={field} placeholder="बोलें या यहाँ लिखें"/>
  <button type="button" onClick={()=>review(heard)} className="min-h-11 rounded-xl border border-lux-line font-bold">हिसाब तैयार करें</button>
  {error&&<p role="alert" className="text-lux-rose font-bold">{error}</p>}
  {draft&&<form action={action} className="grid gap-3 rounded-2xl bg-lux-canvas p-3">
   <input type="hidden" name="action" value={draft.kind}/><input type="hidden" name="key" value={key}/>
   <strong className="text-lg">{purchase?'माल प्राप्ति':'खर्च'} — जानकारी जांचें</strong>
   {purchase?<><label>सप्लायर<select required className={field} name="supplier" value={draft.supplierId} onChange={e=>update('supplierId',e.target.value)}><option value="">सप्लायर चुनें</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>सामान<select required className={field} name="product-0" value={draft.productKey} onChange={e=>{const p=products.find(p=>p.id+':'+(p.variantId??0)+':'+p.pricingUnit===e.target.value);setDraft(d=>d?{...d,productKey:e.target.value,rate:p?.purchasePrice?String(p.purchasePrice):''}:null)}}><option value="">सामान चुनें</option>{products.map(p=><option key={p.id+':'+(p.variantId??0)} value={p.id+':'+(p.variantId??0)+':'+p.pricingUnit}>{p.name} {p.variantLabel} · {p.pricingUnit}</option>)}</select></label>
    <div className="grid grid-cols-2 gap-2">{([['quantity','quantity-0','मात्रा'],['rate','rate-0','प्रति इकाई भाव'],['damaged','damaged-0','खराब मात्रा'],['paid','paid','अभी दिए']] as const).map(([k,n,l])=><label key={k}>{l}<input required type="number" min={k==='quantity'?0.001:k==='rate'?0.01:0} step={k==='quantity'||k==='damaged'?'0.001':'0.01'} name={n} value={draft[k]} onChange={e=>update(k,e.target.value)} className={field}/></label>)}</div>
    <label>बैच / शेड<input name="batch-0" maxLength={80} className={field} value={draft.batch} onChange={e=>update('batch',e.target.value)}/></label>
    <input type="hidden" name="tax" value="0"/><input type="hidden" name="transport" value="0"/><input type="hidden" name="loading" value="0"/>
    <div className="rounded-xl bg-lux-ink text-white p-3">कुल खरीद <strong>{formatINR(total)}</strong><p>बाकी {formatINR(total-Number(draft.paid||0))}</p></div>
   </>:<><label>खर्च का प्रकार<select name="category" required className={field} value={draft.category} onChange={e=>update('category',e.target.value)}><option value="">प्रकार चुनें</option>{EXPENSE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>राशि<input name="amount" required min="0.01" step="0.01" type="number" value={draft.amount} onChange={e=>update('amount',e.target.value)} className={field}/></label><label>नोट<input name="note" maxLength={255} className={field}/></label></>}
   <label>भुगतान का तरीका<select name="method" required value={draft.method} className={field} onChange={e=>update('method',e.target.value)}><option value="">तरीका चुनें</option>{Object.entries(PAYMENT_METHOD_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <Submit valid={valid}/>
   <button type="button" className="min-h-11 rounded-xl border border-lux-line" onClick={()=>setDraft(null)}>रद्द करें</button>
  </form>}
 </section>
}

