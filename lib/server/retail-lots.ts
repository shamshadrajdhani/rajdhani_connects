
import { z } from 'zod'
import { execute, query, queryOne, withTransaction, type Conn } from './db'
import { writeAudit } from './audit'
import { isPricingUnit, type PricingUnit } from '@/lib/retail/types'
import { lotMilli, planLotSale, slabQuantity } from '@/lib/retail/lots'
import { fromPaise, toPaise, multiplyToPaise } from '@/lib/retail/money'

type Admin = { adminId: number }
type Target = { product_id:number; variant_id:number|null; name:string; unit:PricingUnit; stock:number; cost:number }
type LotRow = { id:number; productId:number; variantId:number|null; kind:'tile_batch'|'marble_slab'; batchCode:string; shade:string|null; calibre:string|null; slabLengthFt:number|null; slabWidthFt:number|null; quantity:number; remainingQty:number; unit:PricingUnit; costRate:number; note:string|null; createdAt:string }
const lotSelect = 'SELECT id,product_id AS productId,variant_id AS variantId,kind,batch_code AS batchCode,shade,calibre,slab_length_ft AS slabLengthFt,slab_width_ft AS slabWidthFt,quantity,remaining_qty AS remainingQty,unit,cost_rate AS costRate,note,created_at AS createdAt FROM retail_inventory_lots'
const targetSchema = z.object({ productId:z.coerce.number().int().positive(),variantId:z.coerce.number().int().nonnegative().transform(v=>v||null),idempotencyKey:z.string().trim().min(8).max(80) })
const assignSchema = targetSchema.extend({kind:z.enum(['tile_batch','marble_slab']),batchCode:z.string().trim().min(1).max(80),shade:z.string().trim().max(80).default(''),calibre:z.string().trim().max(80).default(''),quantity:z.coerce.number().positive().max(10_000_000).optional(),lengthFt:z.coerce.number().nonnegative().optional(),widthFt:z.coerce.number().nonnegative().optional(),note:z.string().trim().max(255).default('')})
const lossSchema = targetSchema.extend({lotId:z.coerce.number().int().nonnegative().transform(v=>v||null),quantity:z.coerce.number().positive().max(10_000_000),reason:z.enum(['broken','defective','cut_loss','other']),note:z.string().trim().max(255).default('')})
const q3=(n:number)=>lotMilli(n)/1000
const fail=(error:unknown)=>({ok:false as const,error:error instanceof LotStockError?error.message:'स्टॉक अपडेट नहीं हुआ — सही नाप, मात्रा और जानकारी देखें'})
export class LotStockError extends Error { constructor(message:string){super(message);this.name='LotStockError'} }

async function lockTarget(conn:Conn, productId:number, variantId:number|null):Promise<Target>{
  const row=await queryOne<{id:number;name:string;stock_qty:number;pricing_unit:string;purchase_price:number}>(
    variantId?'SELECT v.id,CONCAT(p.name,\' · \',v.label) AS name,v.stock_qty,v.pricing_unit,v.purchase_price FROM product_variants v JOIN products p ON p.id=v.product_id WHERE v.id=? AND p.id=? FOR UPDATE':'SELECT id,name,stock_qty,pricing_unit,purchase_price FROM products WHERE id=? FOR UPDATE',
    variantId?[variantId,productId]:[productId],conn)
  if(!row||!isPricingUnit(row.pricing_unit))throw new LotStockError('सामान नहीं मिला या उसकी इकाई ठीक नहीं है')
  return {product_id:productId,variant_id:variantId,name:row.name,unit:row.pricing_unit,stock:Number(row.stock_qty),cost:Number(row.purchase_price)||0}
}
async function lockedLots(conn:Conn, productId:number,variantId:number|null){
  return query<LotRow>(lotSelect+' WHERE product_id=? AND variant_id <=> ? ORDER BY id FOR UPDATE',[productId,variantId],conn)
}
const tracked = (rows:LotRow[])=>rows.reduce((n,l)=>n+lotMilli(Number(l.remainingQty)),0)/1000
function available(target:Target,rows:LotRow[]){
  if(lotMilli(tracked(rows))>lotMilli(target.stock))throw new LotStockError('बैच का हिसाब स्टॉक से अधिक है — पहले स्टॉक जांचें')
  return q3(target.stock-tracked(rows))
}

/** For generic stock corrections, only unassigned physical stock can be removed. */
export async function checkUnassignedReduction(conn:Conn,productId:number,variantId:number|null,next:number):Promise<string|null>{
  const rows=await lockedLots(conn,productId,variantId)
  if(lotMilli(next)<lotMilli(tracked(rows))) return 'इतना माल बैच/स्लैब में दर्ज है। पहले संबंधित बैच से माल हटाएं या खराब माल दर्ज करें।'
  return null
}

/** Called inside sale transaction BEFORE global stock decrement; records allocated physical batch. */
export async function consumeLotForSale(conn:Conn,admin:Admin,productId:number,variantId:number|null,quantity:number,invoiceItemId:number,requestedLotId?:number|null):Promise<string|null>{
  const target=await lockTarget(conn,productId,variantId)
  const rows=await lockedLots(conn,productId,variantId)
  const plan=planLotSale(target.stock,quantity,rows,requestedLotId)
  if(!plan.ok)throw new LotStockError(target.name+': '+plan.error)
  if(plan.lotId===null)return null
  const lot=rows.find(l=>l.id===plan.lotId)!
  const qty=q3(quantity)
  const changed=await execute('UPDATE retail_inventory_lots SET remaining_qty=remaining_qty-? WHERE id=? AND remaining_qty>=?',[qty,lot.id,qty],conn)
  if(changed.affectedRows!==1)throw new LotStockError('बैच में स्टॉक कम है — फिर कोशिश करें')
  await execute("INSERT INTO retail_lot_events(lot_id,event_type,quantity,invoice_item_id,created_by_admin_id) VALUES (?,'sale_out',?,?,?)",[lot.id,qty,invoiceItemId,admin.adminId],conn)
  return [lot.batchCode,lot.shade,lot.calibre].filter(Boolean).join(' / ')
}

export async function assignInventoryLot(admin:Admin,raw:unknown){
  const parsed=assignSchema.safeParse(raw)
  if(!parsed.success)return {ok:false as const,error:'बैच नंबर, सही सामान और मात्रा/नाप भरें'}
  const x=parsed.data
  try{return await withTransaction(async conn=>{
    const t=await lockTarget(conn,x.productId,x.variantId)
    const existing=await queryOne<{id:number;product_id:number;variant_id:number|null}>('SELECT id,product_id,variant_id FROM retail_inventory_lots WHERE idempotency_key=?',[x.idempotencyKey],conn)
    if(existing){if(existing.product_id!==t.product_id||existing.variant_id!==t.variant_id)throw new LotStockError('इस अनुरोध का इस्तेमाल हो चुका है');return {ok:true as const,id:existing.id}}
    const rows=await lockedLots(conn,x.productId,x.variantId)
    const qty=x.kind==='marble_slab'?slabQuantity(x.lengthFt??0,x.widthFt??0,t.unit):q3(x.quantity??0)
    if(qty<=0)throw new LotStockError('मात्रा 0 से ज़्यादा हो')
    if(x.kind==='tile_batch'&&!x.shade)throw new LotStockError('एक समान शेड का नाम या कोड लिखें')
    if(x.kind==='marble_slab'&&rows.some(l=>l.kind==='marble_slab'&&l.batchCode.toLowerCase()===x.batchCode.toLowerCase()))throw new LotStockError('इस सामान में यह स्लैब नंबर पहले से है')
    if(qty>available(t,rows))throw new LotStockError('इतना बिना बैच वाला माल नहीं है। पहले नया माल प्राप्त करें।')
    const result=await execute('INSERT INTO retail_inventory_lots(product_id,variant_id,kind,batch_code,shade,calibre,slab_length_ft,slab_width_ft,quantity,remaining_qty,unit,cost_rate,note,idempotency_key,created_by_admin_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[x.productId,x.variantId,x.kind,x.batchCode,x.shade||null,x.calibre||null,x.kind==='marble_slab'?x.lengthFt:null,x.kind==='marble_slab'?x.widthFt:null,qty,qty,t.unit,t.cost,x.note||null,x.idempotencyKey,admin.adminId],conn)
    const id=Number(result.insertId)
    await execute("INSERT INTO retail_lot_events(lot_id,event_type,quantity,created_by_admin_id) VALUES (?,'assign',?,?)",[id,qty,admin.adminId],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'inventory_lot.assign',entityType:'retail_inventory_lot',entityId:id,summary:t.name+' — '+x.batchCode,metadata:{quantity:qty,unit:t.unit}},conn)
    return {ok:true as const,id}
  })}catch(error){return fail(error)}
}

export async function recordInventoryLoss(admin:Admin,raw:unknown){
  const parsed=lossSchema.safeParse(raw)
  if(!parsed.success)return {ok:false as const,error:'सामान, सही मात्रा और वजह भरें'}
  const x=parsed.data
  try{return await withTransaction(async conn=>{
    const t=await lockTarget(conn,x.productId,x.variantId)
    const existing=await queryOne<{id:number;product_id:number;variant_id:number|null}>('SELECT id,product_id,variant_id FROM retail_inventory_losses WHERE idempotency_key=?',[x.idempotencyKey],conn)
    if(existing){if(existing.product_id!==t.product_id||existing.variant_id!==t.variant_id)throw new LotStockError('इस अनुरोध का इस्तेमाल हो चुका है');return {ok:true as const,id:existing.id}}
    const rows=await lockedLots(conn,x.productId,x.variantId)
    const free=available(t,rows)
    const qty=q3(x.quantity)
    const lot=x.lotId?rows.find(l=>l.id===x.lotId):null
    if(x.lotId&&!lot)throw new LotStockError('यह बैच इस सामान में नहीं है')
    if(qty<=0||qty>(lot?Number(lot.remainingQty):free))throw new LotStockError('इतना माल उपलब्ध नहीं है — मात्रा या बैच जांचें')
    if(qty>t.stock)throw new LotStockError('इतना स्टॉक नहीं है')
    const cost=lot?Number(lot.costRate):t.cost
    const result=await execute('INSERT INTO retail_inventory_losses(product_id,variant_id,lot_id,reason,quantity,unit,cost_rate,loss_amount,note,idempotency_key,created_by_admin_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[x.productId,x.variantId,x.lotId,x.reason,qty,t.unit,cost,fromPaise(multiplyToPaise(qty,cost)),x.note||null,x.idempotencyKey,admin.adminId],conn)
    const id=Number(result.insertId)
    if(lot){
      const changed=await execute('UPDATE retail_inventory_lots SET remaining_qty=remaining_qty-? WHERE id=? AND remaining_qty>=?',[qty,lot.id,qty],conn)
      if(changed.affectedRows!==1)throw new LotStockError('बैच में माल कम है')
      await execute("INSERT INTO retail_lot_events(lot_id,event_type,quantity,loss_id,created_by_admin_id) VALUES (?,'damage_out',?,?,?)",[lot.id,qty,id,admin.adminId],conn)
    }
    const changed=await execute(x.variantId?'UPDATE product_variants SET stock_qty=stock_qty-? WHERE id=? AND stock_qty>=?':'UPDATE products SET stock_qty=stock_qty-? WHERE id=? AND stock_qty>=?',[qty,x.variantId??x.productId,qty],conn)
    if(changed.affectedRows!==1)throw new LotStockError('स्टॉक में माल कम है')
    await execute("INSERT INTO inventory_movements(product_id,variant_id,movement_type,quantity,unit,reference_type,reference_id,note,created_by_admin_id) VALUES (?,?,'adjustment_out',?,?,'inventory_loss',?,?,?)",[x.productId,x.variantId,qty,t.unit,id,('खराब माल — '+x.reason+(x.note?' · '+x.note:'')).slice(0,255),admin.adminId],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'inventory_loss.record',entityType:'retail_inventory_loss',entityId:id,summary:t.name+' — '+x.reason,metadata:{quantity:qty,unit:t.unit,lotId:x.lotId}},conn)
    return {ok:true as const,id}
  })}catch(error){return fail(error)}
}

/** Return already-sold unusable material without increasing sellable stock. Caller handles money and return record. */
export async function recordReturnedLoss(conn:Conn,admin:Admin,data:{productId:number;variantId:number|null;itemId:number;returnId:number;quantity:number;unit:string;costRate:number;note:string}){
  const qty=q3(data.quantity)
  if(qty<=0)return
  const event=await queryOne<{lot_id:number}>("SELECT lot_id FROM retail_lot_events WHERE invoice_item_id=? AND event_type='sale_out' LIMIT 1",[data.itemId],conn)
  await execute("INSERT INTO retail_inventory_losses(product_id,variant_id,lot_id,reason,origin,quantity,unit,cost_rate,loss_amount,note,invoice_item_id,return_id,idempotency_key,created_by_admin_id) VALUES (?,?,?,'defective','customer_return',?,?,?,?,?,?,?,?,?)",[data.productId,data.variantId,event?.lot_id??null,qty,data.unit,data.costRate,fromPaise(multiplyToPaise(qty,data.costRate)),data.note,data.itemId,data.returnId,'return-loss-'+data.returnId+'-'+data.itemId,admin.adminId],conn)
}

export async function listInventoryLots(){
  return query<LotRow & {name:string}>(lotSelect.replace(' FROM retail_inventory_lots',' ,COALESCE((SELECT CONCAT(p.name,IF(v.label IS NULL,\'\',CONCAT(\' · \',v.label))) FROM products p LEFT JOIN product_variants v ON v.id=retail_inventory_lots.variant_id WHERE p.id=retail_inventory_lots.product_id),\'हटा हुआ सामान\') AS name FROM retail_inventory_lots')+' ORDER BY id DESC')
}
export async function listInventoryLosses(){
  return query<{id:number;name:string;reason:string;origin:string;quantity:number;unit:PricingUnit;lossAmount:number;note:string|null;createdAt:string;batchCode:string|null}>("SELECT l.id,COALESCE(CONCAT(p.name,IF(v.label IS NULL,'',CONCAT(' · ',v.label))),'हटा हुआ सामान') AS name,l.reason,l.origin,l.quantity,l.unit,l.loss_amount AS lossAmount,l.note,l.created_at AS createdAt,b.batch_code AS batchCode FROM retail_inventory_losses l LEFT JOIN products p ON p.id=l.product_id LEFT JOIN product_variants v ON v.id=l.variant_id LEFT JOIN retail_inventory_lots b ON b.id=l.lot_id ORDER BY l.id DESC LIMIT 100")
}
export async function inventoryLossTotal(){
  const r=await queryOne<{n:number;total:number}>('SELECT COUNT(*) AS n,COALESCE(SUM(loss_amount),0) AS total FROM retail_inventory_losses')
  return {count:Number(r?.n??0),lossPaise:toPaise(r?.total??0)}
}

/** Correct a physical allocation without changing actual stock. */
export async function releaseInventoryLot(admin:Admin,raw:unknown){
  const schema=targetSchema.extend({lotId:z.coerce.number().int().positive(),quantity:z.coerce.number().positive().max(10_000_000),note:z.string().trim().min(2).max(255)})
  const parsed=schema.safeParse(raw)
  if(!parsed.success)return {ok:false as const,error:'बैच, मात्रा और सुधार की वजह चुनें'}
  const x=parsed.data
  // A unique request key on the lot event makes a retry safe; no historical rows are deleted.
  try{return await withTransaction(async conn=>{
    const t=await lockTarget(conn,x.productId,x.variantId)
    const old=await queryOne<{id:number;lot_id:number}>('SELECT id,lot_id FROM retail_lot_events WHERE request_key=?',[x.idempotencyKey],conn)
    if(old){if(old.lot_id!==x.lotId)throw new LotStockError('इस अनुरोध का इस्तेमाल हो चुका है');return {ok:true as const,id:old.id}}
    const rows=await lockedLots(conn,x.productId,x.variantId)
    const lot=rows.find(l=>l.id===x.lotId)
    const qty=q3(x.quantity)
    if(!lot||qty<=0||qty>Number(lot.remainingQty))throw new LotStockError('बैच में इतनी मात्रा नहीं है')
    const changed=await execute('UPDATE retail_inventory_lots SET remaining_qty=remaining_qty-? WHERE id=? AND remaining_qty>=?',[qty,lot.id,qty],conn)
    if(changed.affectedRows!==1)throw new LotStockError('बैच में मात्रा कम है')
    const event=await execute("INSERT INTO retail_lot_events(lot_id,event_type,quantity,created_by_admin_id,request_key) VALUES (?,'unassign',?,?,?)",[lot.id,qty,admin.adminId,x.idempotencyKey],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'inventory_lot.unassign',entityType:'retail_inventory_lot',entityId:lot.id,summary:t.name+' — '+x.note,metadata:{quantity:qty,unit:t.unit}},conn)
    return {ok:true as const,id:Number(event.insertId)}
  })}catch(error){return fail(error)}
}


/** Only sale-safe identifiers and labels: never expose purchase cost to cashiers. */
export async function listBillingLots(){
 return query<{id:number;productId:number;variantId:number|null;batchCode:string;shade:string|null;calibre:string|null;remainingQty:number;unit:PricingUnit}>("SELECT id,product_id AS productId,variant_id AS variantId,batch_code AS batchCode,shade,calibre,remaining_qty AS remainingQty,unit FROM retail_inventory_lots WHERE remaining_qty>0 ORDER BY id")
}
