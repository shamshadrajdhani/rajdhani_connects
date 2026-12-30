import { ManagementVoice } from '@/components/admin/retail/management-voice'
import { randomUUID } from 'node:crypto'
import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/server/auth'
import { closeCashDay, createRetailSupplier, managementSummary, openCashDay, payRetailSupplier, postRetailExpense, receiveRetailPurchase } from '@/lib/server/retail-management'
import { listSellableProducts } from '@/lib/server/retail-products'
import { formatINR } from '@/lib/retail/money'
import { PAYMENT_METHOD_LABELS, UNIT_LABELS } from '@/lib/retail/types'

export const metadata = { title: 'दुकान का प्रबंधन — Rajdhani Admin' }
const field = 'min-h-12 w-full rounded-2xl border border-lux-line bg-lux-card px-3 py-2 text-lux-ink'
const submit = 'min-h-12 rounded-2xl bg-lux-violet-strong px-4 py-3 font-bold text-white'
const card = 'flex flex-col gap-3 rounded-[24px] border border-lux-line bg-lux-card p-4'
const number = (data: FormData, key: string) => Number(data.get(key) || 0)
function string(data: FormData, key: string) { return String(data.get(key) ?? '') }
function Method() { return <label className="grid gap-1 font-bold">तरीका<select name="method" className={field}>{Object.entries(PAYMENT_METHOD_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label> }
function Amount({name,label,required=true,defaultValue}:{name:string;label:string;required?:boolean;defaultValue?:string}) {return <label className="grid gap-1 font-bold">{label}<input name={name} type="number" min="0" step="0.01" inputMode="decimal" defaultValue={defaultValue} required={required} className={field}/></label>}

async function managementAction(data: FormData) {
  'use server'
  const admin=await requireAdmin({superAdmin:true})
  let failure=false
  try {
    const action=string(data,'action')
    const key=string(data,'key')
    if(action==='supplier') await createRetailSupplier(admin,{name:string(data,'name'),mobile:string(data,'mobile'),address:string(data,'address'),gstin:string(data,'gstin')})
    else if(action==='purchase') {
      const items=[]
      for(let i=0;i<6;i++) {
        const product=string(data,`product-${i}`)
        if(!product) continue
        const [productId,variant,unit]=product.split(':')
        items.push({productId:Number(productId),variantId:variant==='0'?null:Number(variant),unit,quantity:number(data,`quantity-${i}`),damaged:number(data,`damaged-${i}`),rate:number(data,`rate-${i}`),batch:string(data,`batch-${i}`)})
      }
      await receiveRetailPurchase(admin,{supplierId:number(data,'supplier'),items,supplierInvoice:string(data,'invoice'),tax:number(data,'tax'),transport:number(data,'transport'),loading:number(data,'loading'),paid:number(data,'paid'),method:string(data,'method'),key})
    } else if(action==='supplier-payment') await payRetailSupplier(admin,{supplierId:number(data,'supplier'),amount:number(data,'amount'),method:string(data,'method'),note:string(data,'note'),key})
    else if(action==='expense') await postRetailExpense(admin,{category:string(data,'category'),amount:number(data,'amount'),method:string(data,'method'),note:string(data,'note'),key})
    else if(action==='cash-open') await openCashDay(admin,number(data,'amount'))
    else if(action==='cash-close') await closeCashDay(admin,number(data,'amount'),string(data,'note'))
    else throw new Error('Invalid action')
  } catch(error) { console.error('Retail management action failed',error);failure=true }
  redirect('/admin/management?status='+(failure?'error':'ok'))
}
export default async function ManagementPage({searchParams}:{searchParams:Promise<{status?:string}>}) {
  await requireAdmin({superAdmin:true})
  const [data,products,params]=await Promise.all([managementSummary(),listSellableProducts(),searchParams])
  const supplierSelect=<label className="grid gap-1 font-bold">सप्लायर<select name="supplier" className={field} required defaultValue=""><option value="">सप्लायर चुनें</option>{data.suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  const cash=data.cash
  return <div className="grid gap-5 text-lux-ink">
    <h1 className="text-3xl font-extrabold">दुकान का प्रबंधन</h1>
    {params.status==='ok'&&<p role="status" className="rounded-2xl bg-lux-green-soft p-3 font-bold text-lux-green">हिसाब सुरक्षित हो गया।</p>}
    {params.status==='error'&&<p role="alert" className="rounded-2xl bg-lux-rose-soft p-3 font-bold text-lux-rose">सेव नहीं हुआ। नाप, रकम, बकाया और आवश्यक जानकारी जांचें। दोबारा करने से पहले नीचे हिसाब देखें।</p>}
    <ManagementVoice suppliers={data.suppliers.map(s=>({id:s.id,name:s.name}))} products={products.map(p=>({id:p.id,variantId:p.variantId,name:p.name,hindiName:p.hindiName,aliases:p.aliases,variantLabel:p.variantLabel,pricingUnit:p.pricingUnit,purchasePrice:p.purchasePrice}))} action={managementAction} initialKey={randomUUID()}/>
    <section id="cash" className={card}><h2 className="text-xl font-extrabold">आज का गल्ला</h2>
      <div className="grid grid-cols-2 gap-2"><div>नकद मिले <strong className="block">{formatINR(cash.received/100)}</strong></div><div>सप्लायर को नकद <strong className="block">{formatINR(cash.paid/100)}</strong></div><div>नकद खर्च <strong className="block">{formatINR(cash.expenses/100)}</strong></div><div>अपेक्षित गल्ला <strong className="block">{cash.expected===null?'गल्ला नहीं खोला':formatINR(cash.expected/100)}</strong></div></div>
      {!cash.day?<form action={managementAction} className="grid gap-2"><input type="hidden" name="action" value="cash-open"/><Amount name="amount" label="शुरू का गल्ला"/><button className={submit}>गल्ला खोलें</button></form>:cash.day.closed_at?<p>गल्ला बंद: गिने हुए {formatINR(Number(cash.day.counted_closing))} · बंद करते समय अपेक्षित {formatINR(Number(cash.day.expected_closing))}। बाद के लेनदेन से आज का वर्तमान हिसाब बदल सकता है।</p>:<form action={managementAction} className="grid gap-2"><input type="hidden" name="action" value="cash-close"/><Amount name="amount" label="गिने हुए नकद"/><label>अंतर का कारण<input name="note" className={field}/></label><button className={submit}>गल्ला बंद करें</button></form>}
    </section>
    <details id="suppliers" className={card}><summary className="text-xl font-extrabold cursor-pointer">सप्लायर जोड़ें</summary><form action={managementAction} className="grid gap-2 mt-3"><input name="action" type="hidden" value="supplier"/><label>नाम<input name="name" required minLength={2} maxLength={120} className={field}/></label><label>मोबाइल<input name="mobile" type="tel" className={field}/></label><label>पता<input name="address" className={field}/></label><label>GSTIN<input name="gstin" className={field}/></label><button className={submit}>सप्लायर सेव करें</button></form></details>
    <details id="purchase" className={card}><summary className="text-xl font-extrabold cursor-pointer">नया माल आया</summary><form action={managementAction} className="grid gap-3 mt-3"><input name="action" type="hidden" value="purchase"/><input name="key" type="hidden" value={randomUUID()}/>{supplierSelect}
      <label>सप्लायर बिल नंबर<input name="invoice" className={field}/></label>
      {Array.from({length:6},(_,i)=><details key={i} open={i===0} className="rounded-2xl border border-lux-line p-3"><summary className="font-bold cursor-pointer">सामान {i+1}</summary><div className="mt-2 grid gap-2"><label>सामान और इकाई<select name={`product-${i}`} defaultValue="" className={field}><option value="">सामान चुनें</option>{products.map(p=><option key={`${p.id}:${p.variantId??0}`} value={`${p.id}:${p.variantId??0}:${p.pricingUnit}`}>{p.hindiName||p.name} {p.variantLabel||''} — {UNIT_LABELS[p.pricingUnit].hi}</option>)}</select></label><label>कुल मात्रा<input name={`quantity-${i}`} type="number" min="0" step="0.001" className={field}/></label><label>खराब मात्रा<input name={`damaged-${i}`} type="number" min="0" step="0.001" defaultValue="0" className={field}/></label><Amount name={`rate-${i}`} label="प्रति इकाई खरीद भाव" required={false}/><label>बैच / शेड<input name={`batch-${i}`} className={field}/></label></div></details>)}
      <Amount name="tax" label="टैक्स राशि" defaultValue="0"/><Amount name="transport" label="भाड़ा" defaultValue="0"/><Amount name="loading" label="मजदूरी" defaultValue="0"/><Amount name="paid" label="अभी दिए" defaultValue="0"/><Method/><p className="text-sm text-lux-muted">जमा करने से पहले मात्रा और भाव जांचें। केवल सही माल स्टॉक में जुड़ेगा।</p><button className={submit}>माल प्राप्ति पक्की करें</button>
    </form></details>
    <details id="supplier-payment" className={card}><summary className="text-xl font-extrabold cursor-pointer">सप्लायर को पैसे दिए</summary><form action={managementAction} className="grid gap-2 mt-3"><input name="action" type="hidden" value="supplier-payment"/><input name="key" type="hidden" value={randomUUID()}/>{supplierSelect}<Amount name="amount" label="कितने पैसे"/><Method/><label>नोट<input name="note" className={field}/></label><button className={submit}>भुगतान दर्ज करें</button></form></details>
    <details id="expenses" className={card}><summary className="text-xl font-extrabold cursor-pointer">दुकान का खर्च</summary><form action={managementAction} className="grid gap-2 mt-3"><input name="action" type="hidden" value="expense"/><input name="key" type="hidden" value={randomUUID()}/><label>खर्च का प्रकार<select name="category" className={field}>{['किराया','बिजली','मजदूरी','परिवहन','मरम्मत','अन्य'].map(v=><option key={v}>{v}</option>)}</select></label><Amount name="amount" label="खर्च राशि"/><Method/><label>नोट<input name="note" className={field}/></label><button className={submit}>खर्च दर्ज करें</button></form></details>
    <section className={card}><h2 className="text-xl font-extrabold">सप्लायर का हिसाब</h2>{data.suppliers.length?data.suppliers.map(s=><div key={s.id} className="flex justify-between border-b border-lux-line py-2"><span>{s.name}<small className="block">{s.mobile}</small></span><strong>बाकी {formatINR(Number(s.outstanding))}</strong></div>):<p>अभी सप्लायर नहीं है</p>}</section>
    <section className={card}><h2 className="text-xl font-extrabold">हाल की खरीद</h2>{data.purchases.map(p=><div key={p.id} className="flex justify-between border-b border-lux-line py-2"><span>{p.supplier_name} · #{p.id}</span><strong>{formatINR(Number(p.total_amount))}</strong></div>)}</section>
    <section className={card}><h2 className="text-xl font-extrabold">हाल के सप्लायर भुगतान</h2>{data.payments.map(p=><div key={p.id} className="flex justify-between border-b border-lux-line py-2"><span>{p.supplier_name} · {p.method}</span><strong>{formatINR(Number(p.amount))}</strong></div>)}</section>
    <section className={card}><h2 className="text-xl font-extrabold">हाल के खर्च</h2>{data.expenses.map(p=><div key={p.id} className="flex justify-between border-b border-lux-line py-2"><span>{p.category} · {p.method}</span><strong>{formatINR(Number(p.amount))}</strong></div>)}</section>
  </div>
}

