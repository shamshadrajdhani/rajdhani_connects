
import assert from 'node:assert/strict'
import { after,before,test } from 'node:test'
import type { RowDataPacket } from 'mysql2/promise'
import { createAdmin,isolatedDatabase } from './harness'

type DB=Awaited<ReturnType<typeof isolatedDatabase>>
let db:DB,admin:{adminId:number;role:string},categoryId:number
const key=()=>crypto.randomUUID()
before(async()=>{
  db=await isolatedDatabase('inventory_lots')
  await db.ensureSchema()
  admin=await createAdmin(db.root)
  categoryId=Number((await db.root.query<RowDataPacket[]>('SELECT id FROM product_categories LIMIT 1'))[0][0].id)
})
after(async()=>{await db?.close()})
async function product(name:string,unit:string,stock:number){
  const {saveProduct,productInputSchema}=await import('@/lib/server/retail-products')
  const result=await saveProduct(admin,null,productInputSchema.parse({categoryId,name,pricingUnit:unit,stockQty:stock,purchasePrice:80,sellingPrice:100,taxRatePct:0}))
  assert.ok(result.ok,JSON.stringify(result));return result.id
}
async function stock(id:number){return Number((await db.root.query<RowDataPacket[]>('SELECT stock_qty FROM products WHERE id=?',[id]))[0][0].stock_qty)}
test('real transactions: allocate batches, consume a single shade, book loss, reject mixed shade and preserve stock on cancel',async()=>{
  const {assignInventoryLot,recordInventoryLoss,listInventoryLots,releaseInventoryLot}=await import('@/lib/server/retail-lots')
  const {adjustStock}=await import('@/lib/server/retail-products')
  const {createInvoice,cancelInvoice}=await import('@/lib/server/billing')
  const id=await product('Test Parking Batch','box',20)
  const common={productId:id,variantId:0,kind:'tile_batch',calibre:'C2'}
  const a=await assignInventoryLot(admin,{...common,batchCode:'B1',shade:'A1',quantity:8,idempotencyKey:key()})
  const b=await assignInventoryLot(admin,{...common,batchCode:'B2',shade:'B1',quantity:7,idempotencyKey:key()})
  assert.ok(a.ok);assert.ok(b.ok);assert.equal(await stock(id),20)
  const getLot=async(lotId:number)=>(await listInventoryLots()).find(l=>l.id===lotId)!
  const sale=await createInvoice(admin,{idempotencyKey:key(),customerId:null,items:[{productId:id,variantId:null,quantity:6,unit:'box'}],received:600})
  assert.ok(sale.ok,JSON.stringify(sale));assert.equal(await stock(id),14);assert.equal((await getLot(a.id)).remainingQty,2)
  const loss={productId:id,variantId:0,lotId:b.id,quantity:2,reason:'broken',note:'test break',idempotencyKey:key()}
  const l1=await recordInventoryLoss(admin,loss),l2=await recordInventoryLoss(admin,loss)
  assert.ok(l1.ok);assert.ok(l2.ok);assert.equal(l1.id,l2.id);assert.equal(await stock(id),12);assert.equal((await getLot(b.id)).remainingQty,5)
  const correction=await adjustStock(admin,{productId:id,variantId:null,quantity:6,mode:'set',note:'must not remove assigned stock',idempotencyKey:key()})
  assert.equal(correction.ok,false)
  assert.equal((await createInvoice(admin,{idempotencyKey:key(),customerId:null,items:[{productId:id,variantId:null,quantity:10,unit:'box'}],received:1000})).ok,false)
  assert.equal(await stock(id),12)
  assert.ok((await cancelInvoice(admin,sale.id,'test cancel')).ok);assert.equal(await stock(id),18)
  const release=await releaseInventoryLot(admin,{productId:id,variantId:0,lotId:b.id,quantity:1,note:'correct lot label',idempotencyKey:key()})
  assert.ok(release.ok);assert.equal(await stock(id),18);assert.equal((await getLot(b.id)).remainingQty,4)
})
test('slab area is calculated server side; duplicate slabs and over-allocation are refused',async()=>{
  const {assignInventoryLot,listInventoryLots}=await import('@/lib/server/retail-lots')
  const id=await product('Test Marble Slab','sqft',45)
  const a=await assignInventoryLot(admin,{productId:id,variantId:0,kind:'marble_slab',batchCode:'SL-1',lengthFt:8,widthFt:4,idempotencyKey:key()})
  assert.ok(a.ok);assert.equal((await listInventoryLots()).find(l=>l.id===a.id)?.remainingQty,32);assert.equal(await stock(id),45)
  assert.equal((await assignInventoryLot(admin,{productId:id,variantId:0,kind:'marble_slab',batchCode:'SL-1',lengthFt:1,widthFt:1,idempotencyKey:key()})).ok,false)
  assert.equal((await assignInventoryLot(admin,{productId:id,variantId:0,kind:'marble_slab',batchCode:'SL-2',lengthFt:8,widthFt:4,idempotencyKey:key()})).ok,false)
})

