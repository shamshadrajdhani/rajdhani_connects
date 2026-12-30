import { z } from 'zod'
import { query, queryOne, execute, withTransaction, isDuplicateKeyError, type Conn } from './db'
import { writeAudit } from './audit'
import { istToday } from './retail-settings'
import { fromPaise, toPaise } from '@/lib/retail/money'
import { isPricingUnit } from '@/lib/retail/types'

type Admin = { adminId: number; role: string }
const method = z.enum(['cash','upi','bank','card','other'])
const money = z.coerce.number().min(0).max(100_000_000)
const key = z.string().min(8).max(70)
const label = z.string().trim().max(255)
const positiveId = z.coerce.number().int().positive()
const supplierSchema = z.object({ name: z.string().trim().min(2).max(120), mobile: z.string().trim().max(20), address: label, gstin: z.string().trim().max(30) })
const purchaseSchema = z.object({
  supplierId: positiveId, items: z.array(z.object({ productId: positiveId, variantId: positiveId.nullable(), unit: z.string().refine(isPricingUnit), quantity: z.coerce.number().positive().max(1000000), damaged: z.coerce.number().min(0).max(1000000), rate: money, batch: z.string().trim().max(80) })).min(1).max(60),
  supplierInvoice: z.string().trim().max(100), tax: money, transport: money, loading: money, paid: money, method, key,
}).refine(x => x.items.every(i => i.damaged <= i.quantity && Math.abs(i.quantity*1000-Math.round(i.quantity*1000)) < 1e-6 && Math.abs(i.damaged*1000-Math.round(i.damaged*1000)) < 1e-6), 'मात्रा ठीक करें')
const supplierPaymentSchema = z.object({ supplierId: positiveId, amount: money.refine(v => toPaise(v)>0), method, note: label, key })
const expenseSchema = z.object({ category: z.enum(['किराया','बिजली','मजदूरी','परिवहन','मरम्मत','अन्य']), amount: money.refine(v => toPaise(v)>0), method, note: label, key })
function owner(admin: Admin) { if (admin.role !== 'super_admin') throw new Error('केवल दुकान मालिक यह काम कर सकता है') }

export async function createRetailSupplier(admin: Admin, raw: unknown) {
  owner(admin)
  const v = supplierSchema.parse(raw)
  await withTransaction(async conn => {
    const r = await execute('INSERT INTO retail_suppliers(name,mobile,address,gstin) VALUES (?,?,?,?)', [v.name,v.mobile || null,v.address || null,v.gstin || null],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'supplier.create',entityType:'retail_supplier',entityId:Number(r.insertId),summary:v.name},conn)
  })
}

export async function supplierBalance(supplierId: number, conn?: Conn) {
  const r = await queryOne<{ total: string | number }>(`SELECT (SELECT COALESCE(SUM(total_amount),0) FROM retail_purchases WHERE supplier_id=?) -
    (SELECT COALESCE(SUM(amount),0) FROM retail_supplier_payments WHERE supplier_id=?) AS total`,[supplierId,supplierId],conn)
  return toPaise(r?.total ?? 0)
}

export async function receiveRetailPurchase(admin: Admin, raw: unknown) {
  owner(admin)
  const v = purchaseSchema.parse(raw)
  const total = v.items.reduce((sum,i)=>sum+Math.round(i.quantity*toPaise(i.rate)),0)+toPaise(v.tax)+toPaise(v.transport)+toPaise(v.loading)
  if (total <= 0 || toPaise(v.paid)>total) throw new Error('खरीद और भुगतान की रकम ठीक करें')
  try {
    return await withTransaction(async conn => {
      const supplier = await queryOne('SELECT id FROM retail_suppliers WHERE id=? FOR UPDATE',[v.supplierId],conn)
      if (!supplier) throw new Error('सप्लायर नहीं मिला')
      const posted = await queryOne<{ id:number }>('SELECT id FROM retail_purchases WHERE idempotency_key=?',[v.key],conn)
      if (posted) return Number(posted.id)
      const purchase = await execute('INSERT INTO retail_purchases(supplier_id,supplier_invoice,total_amount,transport,loading_cost,tax_amount,received_on,idempotency_key,created_by_admin_id) VALUES (?,?,?,?,?,?,?,?,?)',[v.supplierId,v.supplierInvoice||null,fromPaise(total),fromPaise(toPaise(v.transport)),fromPaise(toPaise(v.loading)),fromPaise(toPaise(v.tax)),istToday(),v.key,admin.adminId],conn)
      const id = Number(purchase.insertId)
      for (const item of [...v.items].sort((a,b)=>a.productId-b.productId || (a.variantId??0)-(b.variantId??0))) {
        const product = await queryOne<{name:string;pricing_unit:string;status:string}>(item.variantId
          ? `SELECT CONCAT(p.name,' / ',v.label) AS name,v.pricing_unit,v.status FROM product_variants v JOIN products p ON p.id=v.product_id WHERE v.id=? AND v.product_id=? AND p.status='active' FOR UPDATE`
          : 'SELECT name,pricing_unit,status FROM products WHERE id=? FOR UPDATE',item.variantId ? [item.variantId,item.productId] : [item.productId],conn)
        if (!product || product.status!=='active' || product.pricing_unit!==item.unit) throw new Error('सामान की इकाई बदल गई — फिर चुनें')
        await execute('INSERT INTO retail_purchase_items(purchase_id,product_id,variant_id,product_name,unit,quantity,damaged_qty,rate,batch_label) VALUES (?,?,?,?,?,?,?,?,?)',[id,item.productId,item.variantId,product.name,item.unit,item.quantity,item.damaged,fromPaise(toPaise(item.rate)),item.batch||null],conn)
        const good=Math.round((item.quantity-item.damaged)*1000)/1000
        if(good>0) {
          await execute(item.variantId?'UPDATE product_variants SET stock_qty=stock_qty+? WHERE id=?':'UPDATE products SET stock_qty=stock_qty+? WHERE id=?',[good,item.variantId??item.productId],conn)
          await execute("INSERT INTO inventory_movements(product_id,variant_id,movement_type,quantity,unit,reference_type,reference_id,note,created_by_admin_id) VALUES (?,?,'purchase_in',?,?,'retail_purchase',?,?,?)",[item.productId,item.variantId,good,item.unit,id,'माल प्राप्त',admin.adminId],conn)
        }
      }
      if(toPaise(v.paid)>0) await execute('INSERT INTO retail_supplier_payments(supplier_id,purchase_id,amount,method,paid_on,idempotency_key,created_by_admin_id) VALUES (?,?,?,?,?,?,?)',[v.supplierId,id,fromPaise(toPaise(v.paid)),v.method,istToday(),v.key+'-pay',admin.adminId],conn)
      await writeAudit({actorType:'admin',actorId:admin.adminId,action:'purchase.receive',entityType:'retail_purchase',entityId:id,metadata:{supplierId:v.supplierId,totalPaise:total}},conn)
      return id
    })
  } catch(error) {
    if(isDuplicateKeyError(error)) {
      const existing=await queryOne<{id:number}>('SELECT id FROM retail_purchases WHERE idempotency_key=?',[v.key])
      if(existing) return Number(existing.id)
    }
    throw error
  }
}

export async function payRetailSupplier(admin:Admin, raw:unknown) {
  owner(admin)
  const v=supplierPaymentSchema.parse(raw)
  await withTransaction(async conn=>{
    if(!await queryOne('SELECT id FROM retail_suppliers WHERE id=? FOR UPDATE',[v.supplierId],conn)) throw new Error('सप्लायर नहीं मिला')
    if(await queryOne('SELECT id FROM retail_supplier_payments WHERE idempotency_key=?',[v.key],conn)) return
    if(toPaise(v.amount)>await supplierBalance(v.supplierId,conn)) throw new Error('बकाया से ज्यादा भुगतान नहीं कर सकते')
    const r=await execute('INSERT INTO retail_supplier_payments(supplier_id,amount,method,paid_on,note,idempotency_key,created_by_admin_id) VALUES (?,?,?,?,?,?,?)',[v.supplierId,fromPaise(toPaise(v.amount)),v.method,istToday(),v.note||null,v.key,admin.adminId],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'supplier.pay',entityType:'retail_supplier_payment',entityId:Number(r.insertId)},conn)
  })
}

export async function postRetailExpense(admin:Admin,raw:unknown) {
  owner(admin)
  const v=expenseSchema.parse(raw)
  await withTransaction(async conn=>{
    if(await queryOne('SELECT id FROM retail_expenses WHERE idempotency_key=?',[v.key],conn)) return
    const r=await execute('INSERT INTO retail_expenses(category,amount,method,spent_on,note,idempotency_key,created_by_admin_id) VALUES (?,?,?,?,?,?,?)',[v.category,fromPaise(toPaise(v.amount)),v.method,istToday(),v.note||null,v.key,admin.adminId],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'expense.record',entityType:'retail_expense',entityId:Number(r.insertId)},conn)
  })
}

export async function cashDay(date=istToday(),conn?:Conn) {
  const day=await queryOne<{opening_amount:number;expected_closing:number|null;counted_closing:number|null;closed_at:string|null}>('SELECT opening_amount,expected_closing,counted_closing,closed_at FROM retail_cash_days WHERE shop_date=?',[date],conn)
  const amounts=await queryOne<{received:number;paid:number;expenses:number}>(`SELECT
    (SELECT COALESCE(SUM(amount),0) FROM invoice_payments WHERE paid_on=? AND method='cash') AS received,
    (SELECT COALESCE(SUM(amount),0) FROM retail_supplier_payments WHERE paid_on=? AND method='cash') AS paid,
    (SELECT COALESCE(SUM(amount),0) FROM retail_expenses WHERE spent_on=? AND method='cash') AS expenses`,[date,date,date],conn)
  const received=toPaise(amounts?.received??0),paid=toPaise(amounts?.paid??0),expenses=toPaise(amounts?.expenses??0)
  return {day,received,paid,expenses,expected: day?toPaise(day.opening_amount)+received-paid-expenses:null}
}

export async function openCashDay(admin:Admin, amount:unknown) {
  owner(admin)
  const value=money.parse(amount)
  await withTransaction(async conn=>{
    await execute('INSERT INTO retail_cash_days(shop_date,opening_amount,opened_by) VALUES (?,?,?)',[istToday(),fromPaise(toPaise(value)),admin.adminId],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'cash.open',entityType:'retail_cash_day',summary:istToday()},conn)
  })
}
export async function closeCashDay(admin:Admin, amount:unknown,note:unknown) {
  owner(admin)
  const value=money.parse(amount), reason=label.parse(note)
  await withTransaction(async conn=>{
    if(!await queryOne('SELECT shop_date FROM retail_cash_days WHERE shop_date=? AND closed_at IS NULL FOR UPDATE',[istToday()],conn)) throw new Error('गल्ला खुला नहीं है या बंद हो चुका है')
    const cash=await cashDay(istToday(),conn)
    if(cash.expected===null) throw new Error('गल्ला खुला नहीं है')
    if(cash.expected!==toPaise(value)&&!reason.trim()) throw new Error('अंतर का कारण लिखें')
    await execute('UPDATE retail_cash_days SET expected_closing=?,counted_closing=?,closed_by=?,closed_at=UTC_TIMESTAMP(),note=? WHERE shop_date=?',[fromPaise(cash.expected),fromPaise(toPaise(value)),admin.adminId,reason||null,istToday()],conn)
    await writeAudit({actorType:'admin',actorId:admin.adminId,action:'cash.close',entityType:'retail_cash_day',summary:istToday(),metadata:{expected:cash.expected,counted:toPaise(value)}},conn)
  })
}

export async function managementSummary() {
  const [suppliers,purchases,payments,expenses,cash]=await Promise.all([
    query<{id:number;name:string;mobile:string|null;outstanding:number}>(`SELECT s.id,s.name,s.mobile,(SELECT COALESCE(SUM(total_amount),0) FROM retail_purchases WHERE supplier_id=s.id)-(SELECT COALESCE(SUM(amount),0) FROM retail_supplier_payments WHERE supplier_id=s.id) AS outstanding FROM retail_suppliers s ORDER BY s.name,s.id`),
    query<{id:number;supplier_name:string;total_amount:number;received_on:string}>(`SELECT p.id,s.name supplier_name,p.total_amount,p.received_on FROM retail_purchases p JOIN retail_suppliers s ON s.id=p.supplier_id ORDER BY p.id DESC LIMIT 50`),
    query<{id:number;supplier_name:string;amount:number;method:string;paid_on:string}>(`SELECT p.id,s.name supplier_name,p.amount,p.method,p.paid_on FROM retail_supplier_payments p JOIN retail_suppliers s ON s.id=p.supplier_id ORDER BY p.id DESC LIMIT 50`),
    query<{id:number;category:string;amount:number;method:string;spent_on:string}>('SELECT id,category,amount,method,spent_on FROM retail_expenses ORDER BY id DESC LIMIT 50'),
    cashDay(),
  ])
  return {suppliers,purchases,payments,expenses,cash}
}
