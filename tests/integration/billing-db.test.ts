import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { RowDataPacket } from 'mysql2/promise'
import { createAdmin, isolatedDatabase } from './harness'

type Db = Awaited<ReturnType<typeof isolatedDatabase>>
let db: Db
let admin: { adminId: number; role: string }
let categoryId = 0
let customerId = 0
const key = () => crypto.randomUUID()

async function product(name: string, price: number, unit: string, stock: number, extra: Record<string, unknown> = {}) {
  const { saveProduct, productInputSchema } = await import('@/lib/server/retail-products')
  const r = await saveProduct(admin, null, productInputSchema.parse({ categoryId, name, sellingPrice: price, purchasePrice: 0, pricingUnit: unit, stockQty: stock, taxRatePct: 0, ...(unit==='box'?{piecesPerBox:2,coveragePerBoxSqft:16}:{}), ...extra }))
  assert.ok(r.ok, JSON.stringify(r))
  return r.id
}
const stockOf = async (id: number) => Number((await db.root.query<RowDataPacket[]>('SELECT stock_qty q FROM products WHERE id=?', [id]))[0][0].q)
const one = async (sql: string, p: unknown[] = []) => (await db.root.query<RowDataPacket[]>(sql, p))[0][0]

before(async () => {
  db = await isolatedDatabase('billing')
  await db.ensureSchema()
  admin = await createAdmin(db.root)
  categoryId = Number((await one('SELECT id FROM product_categories ORDER BY id LIMIT 1')).id)
  const { saveCustomer } = await import('@/lib/server/customers')
  const c = await saveCustomer(admin, null, { name: 'रमेश कुमार', mobile: '9000000001', address: null, notes: null, photoUrl: null })
  assert.ok(c.ok)
  customerId = c.id
})
after(async () => { await db.close() })

test('brief examples: 100 sq ft at 85 = 8500; 10 boxes at 800 = 8000 with 40 pieces', async () => {
  const { createInvoice, getInvoice } = await import('@/lib/server/billing')
  const marble = await product('White Marble', 85, 'sqft', 500)
  const tile = await product('Floor Tile 2x2', 800, 'box', 50, { piecesPerBox: 4, coveragePerBoxSqft: 16 })
  const r = await createInvoice(admin, { idempotencyKey: key(), customerId, items: [{ productId: marble, variantId: null, quantity: 100, unit: 'sqft' }, { productId: tile, variantId: null, quantity: 10, unit: 'box' }], discount: { type: 'amount', value: 200 }, received: 5000, rate: 1 })
  assert.ok(r.ok, JSON.stringify(r))
  const inv = await getInvoice(r.id)
  assert.equal(inv!.items[0].lineAmount, 8500)
  assert.equal(inv!.items[1].lineAmount, 8000)
  assert.equal(inv!.items[1].pieces, 40)
  assert.equal(inv!.items[1].coverageSqft, 160)
  assert.equal(inv!.totalAmount, 16300)
  assert.equal(inv!.balanceAmount, 11300)
  assert.equal(await stockOf(marble), 400)
  assert.equal(await stockOf(tile), 40)
})

test('double tap: concurrent submits with one key post one bill and both get it back', async () => {
  const { createInvoice } = await import('@/lib/server/billing')
  const p = await product('Double Tap Tile', 100, 'box', 20)
  const input = { idempotencyKey: key(), customerId, items: [{ productId: p, variantId: null, quantity: 3, unit: 'box' }], received: 0 }
  const results = await Promise.all([createInvoice(admin, input), createInvoice(admin, input), createInvoice(admin, input)])
  assert.deepEqual(results.map((r) => r.ok), [true, true, true], JSON.stringify(results))
  assert.equal(new Set(results.map((r) => (r.ok ? r.id : 0))).size, 1)
  assert.equal(await stockOf(p), 17)
})

test('twelve simultaneous bills never oversell and never lock up the connection pool', { timeout: 10_000 }, async () => {
  const { createInvoice } = await import('@/lib/server/billing')
  const a = await product('Race A', 10, 'box', 5)
  const b = await product('Race B', 10, 'box', 100)
  const line = (id: number) => ({ productId: id, variantId: null, quantity: 1, unit: 'box' })
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => createInvoice(admin, { idempotencyKey: key(), customerId, items: i % 2 ? [line(a), line(b)] : [line(b), line(a)], received: 0 })))
  assert.equal(results.filter((r) => r.ok).length, 5, JSON.stringify(results.filter((r) => !r.ok).map((r) => !r.ok && r.error)))
  assert.equal(await stockOf(a), 0)
  assert.equal(await stockOf(b), 95)
})

test('cancelling restores stock once and reverses cash in the method it was taken', async () => {
  const { createInvoice, cancelInvoice } = await import('@/lib/server/billing')
  const p = await product('Cancel Tile', 100, 'box', 10)
  const r = await createInvoice(admin, { idempotencyKey: key(), customerId, items: [{ productId: p, variantId: null, quantity: 4, unit: 'box' }], received: 400, paymentMethod: 'cash' })
  assert.ok(r.ok)
  assert.ok((await cancelInvoice(admin, r.id, 'गलत बिल')).ok)
  assert.equal((await cancelInvoice(admin, r.id, 'गलत बिल')).ok, false)
  assert.equal(await stockOf(p), 10)
  const cash = await one("SELECT COALESCE(SUM(amount),0) t FROM invoice_payments WHERE invoice_id=? AND method='cash'", [r.id])
  assert.equal(Number(cash.t), 0)
})

test('credit needs a known customer, and customer details come from the database', async () => {
  const { createInvoice, getInvoice } = await import('@/lib/server/billing')
  const p = await product('Credit Tile', 100, 'box', 10)
  const items = [{ productId: p, variantId: null, quantity: 1, unit: 'box' }]
  assert.equal((await createInvoice(admin, { idempotencyKey: key(), customerId: null, items, received: 0 })).ok, false, 'udhar without a customer can never be collected')
  assert.ok((await createInvoice(admin, { idempotencyKey: key(), customerId: null, items, received: 100 })).ok)
  const named = await createInvoice(admin, { idempotencyKey: key(), customerId, customerName: 'Someone Else', items, received: 0 })
  assert.ok(named.ok)
  assert.equal((await getInvoice(named.id))!.customerName, 'रमेश कुमार')
})

test('old bills keep their price after the product price changes', async () => {
  const { createInvoice, getInvoice } = await import('@/lib/server/billing')
  const p = await product('Price Tile', 100, 'box', 10)
  const r = await createInvoice(admin, { idempotencyKey: key(), customerId, items: [{ productId: p, variantId: null, quantity: 1, unit: 'box' }], received: 0 })
  assert.ok(r.ok)
  await db.root.query('UPDATE products SET selling_price=999 WHERE id=?', [p])
  assert.equal((await getInvoice(r.id))!.items[0].rate, 100)
})

test('payments settle oldest bills first and refuse more than is owed', async () => {
  const { createInvoice } = await import('@/lib/server/billing')
  const { recordPayment, saveCustomer, getCustomer } = await import('@/lib/server/customers')
  const c = await saveCustomer(admin, null, { name: 'सुरेश', mobile: null, address: null, notes: null, photoUrl: null })
  assert.ok(c.ok)
  const p = await product('Pay Tile', 100, 'box', 10)
  for (let i = 0; i < 2; i++) assert.ok((await createInvoice(admin, { idempotencyKey: key(), customerId: c.id, items: [{ productId: p, variantId: null, quantity: 1, unit: 'box' }], received: 0 })).ok)
  const pay = (amount: number) => recordPayment(admin, { customerId: c.id, invoiceId: null, amount, method: 'cash', note: null, paidOn: null })
  assert.equal((await pay(500)).ok, false)
  assert.ok((await pay(150)).ok)
  assert.equal((await getCustomer(c.id))!.outstandingPaise, 5000)
})

test('returns: discount follows the goods, debt clears first, rest is refunded, stock comes back', async () => {
  const { createInvoice, returnInvoiceItems, getInvoice, cancelInvoice } = await import('@/lib/server/billing')
  const p = await product('Return Tile', 100, 'box', 20)
  const r = await createInvoice(admin, { idempotencyKey: key(), customerId, items: [{ productId: p, variantId: null, quantity: 10, unit: 'box' }], discount: { type: 'percent', value: 10 }, received: 700, paymentMethod: 'upi' })
  assert.ok(r.ok) // 1000 - 10% = 900; 700 paid, 200 owed
  const itemId = (await getInvoice(r.id))!.items[0].id
  const req = { invoiceId: r.id, idempotencyKey: key(), items: [{ itemId, quantity: 4 }], reason: 'बच गया', refundMethod: 'upi' }
  const [a, b] = await Promise.all([returnInvoiceItems(admin, req), returnInvoiceItems(admin, req)])
  assert.ok(a.ok && b.ok, JSON.stringify([a, b]))
  assert.equal(a.id, b.id)
  assert.deepEqual([a.totalPaise, a.creditPaise, a.refundPaise], [36000, 20000, 16000])
  let inv = (await getInvoice(r.id))!
  assert.deepEqual([inv.balanceAmount, inv.receivedAmount, inv.returnedAmount, inv.items[0].returnedQty], [0, 540, 360, 4])
  assert.equal(await stockOf(p), 14)
  assert.equal((await returnInvoiceItems(admin, { ...req, idempotencyKey: key(), items: [{ itemId, quantity: 7 }] })).ok, false)
  assert.ok((await cancelInvoice(admin, r.id, 'पूरा रद्द')).ok)
  assert.equal(await stockOf(p), 20)
  assert.equal(Number((await one('SELECT SUM(amount) t FROM invoice_payments WHERE invoice_id=?', [r.id])).t), 0)
  inv = (await getInvoice(r.id))!
  assert.equal(inv.status, 'cancelled')
})

test('repeated taps on payment and stock entry post once', async () => {
  const { createInvoice } = await import('@/lib/server/billing')
  const { recordPayment, saveCustomer, getCustomer } = await import('@/lib/server/customers')
  const { adjustStock } = await import('@/lib/server/retail-products')
  const c = await saveCustomer(admin, null, { name: 'महेश', mobile: null, address: null, notes: null, photoUrl: null })
  assert.ok(c.ok)
  const p = await product('Tap Tile', 100, 'box', 10)
  assert.ok((await createInvoice(admin, { idempotencyKey: key(), customerId: c.id, items: [{ productId: p, variantId: null, quantity: 5, unit: 'box' }], received: 0 })).ok)
  const pay = { customerId: c.id, invoiceId: null, amount: 100, method: 'cash', note: null, paidOn: null, idempotencyKey: key() }
  await Promise.all([recordPayment(admin, pay), recordPayment(admin, pay)])
  assert.equal((await getCustomer(c.id))!.outstandingPaise, 40000)
  const add = { productId: p, variantId: null, quantity: 5, mode: 'add' as const, note: null, idempotencyKey: key() }
  await Promise.all([adjustStock(admin, add), adjustStock(admin, add)])
  assert.equal(await stockOf(p), 10)
})

test('drafts save without touching stock and disappear once billed', async () => {
  const { createInvoice, saveBillDraft, getBillDraft, listBillDrafts } = await import('@/lib/server/billing')
  const p = await product('Draft Tile', 100, 'box', 10)
  const draftKey = key()
  const items = [{ productId: p, variantId: null, quantity: 2, unit: 'box' }]
  assert.ok((await saveBillDraft(admin, { draftKey, customerId, items, received: 0 })).ok)
  assert.equal((await getBillDraft(draftKey))!.items[0].quantity, 2)
  assert.equal(await stockOf(p), 10)
  assert.ok((await createInvoice(admin, { idempotencyKey: draftKey, customerId, items, received: 0 })).ok)
  assert.equal((await listBillDrafts()).some((d) => d.draftKey === draftKey), false)
})

test('reports: sales are net of returns and profit needs every purchase price', async () => {
  const { getSalesReport } = await import('@/lib/server/retail-reports')
  const r = await getSalesReport('today')
  const gross = await one("SELECT SUM(total_amount) t FROM invoices WHERE status='final'")
  const back = await one("SELECT COALESCE(SUM(r.total_amount),0) t FROM invoice_returns r JOIN invoices i ON i.id=r.invoice_id WHERE i.status='final'")
  assert.equal(r.salesPaise, Math.round((Number(gross.t) - Number(back.t)) * 100))
  assert.equal(r.estimatedProfitPaise, null)
})


test('advance deposit, idempotent allocation, return and cancellation never double-count cash', async () => {
  const { createInvoice, getInvoice, returnInvoiceItems, cancelInvoice } = await import('@/lib/server/billing')
  const { recordPayment, saveCustomer, getCustomerAdvanceBalance } = await import('@/lib/server/customers')
  const c = await saveCustomer(admin, null, { name: 'Advance Customer', mobile: null, address: null, notes: null, photoUrl: null })
  assert.ok(c.ok)
  const p = await product('Advance Tile', 100, 'box', 10)
  const base = { customerId: c.id, invoiceId: null, amount: 500, method: 'cash', note: null, paidOn: null }
  const deposit = { ...base, kind: 'deposit' as const, idempotencyKey: key() }
  const first = await Promise.all([recordPayment(admin, deposit), recordPayment(admin, deposit)])
  assert.ok(first.every(x => x.ok))
  assert.equal(await getCustomerAdvanceBalance(c.id), 50000)
  const r = await createInvoice(admin, { idempotencyKey: key(), customerId: c.id, items: [{ productId: p, variantId: null, quantity: 5, unit: 'box' }], received: 0 })
  assert.ok(r.ok)
  const alloc = { ...base, invoiceId: r.id, amount: 400, kind: 'apply' as const, idempotencyKey: key() }
  assert.ok((await recordPayment(admin, alloc)).ok)
  assert.ok((await recordPayment(admin, alloc)).ok)
  assert.equal(await getCustomerAdvanceBalance(c.id), 10000)
  assert.equal((await getInvoice(r.id))!.balanceAmount, 100)
  assert.equal((await recordPayment(admin, { ...alloc, amount: 110, idempotencyKey: key() })).ok, false)
  const inv = await getInvoice(r.id)
  const ret = await returnInvoiceItems(admin, { invoiceId: r.id, idempotencyKey: key(), items: [{ itemId: inv!.items[0].id, quantity: 2 }], reason: 'Test return', refundMethod: 'cash' })
  assert.ok(ret.ok, JSON.stringify(ret))
  assert.equal(await getCustomerAdvanceBalance(c.id), 20000)
  assert.ok((await cancelInvoice(admin, r.id, 'Test cancel')).ok)
  assert.equal(await getCustomerAdvanceBalance(c.id), 50000)
  const actual = await one("SELECT COALESCE(SUM(amount),0) t FROM invoice_payments WHERE customer_id=? AND method <> 'advance'", [c.id])
  assert.equal(Number(actual.t), 500)
  assert.equal(await stockOf(p), 10)
})

test('exact feet sale keeps boxes in stock and stores separate charges on invoice', async()=>{
  const {createInvoice,getInvoice,cancelInvoice}=await import('@/lib/server/billing')
  const id=await product('Glocy Parking Tile',0,'box',20,{sizeWidthFt:2,sizeHeightFt:4,piecesPerBox:2,areaRateSqft:27})
  const r=await createInvoice(admin,{idempotencyKey:key(),items:[{productId:id,variantId:null,quantity:6,unit:'box'}],charges:{loading:100,transport:250,unloading:75},received:3017,expectedTotalPaise:301700})
  assert.ok(r.ok,JSON.stringify(r))
  const inv=await getInvoice(r.id)
  assert.equal(inv!.items[0].coverageSqft,96)
  assert.equal(inv!.items[0].pieces,12)
  assert.equal(inv!.items[0].areaRateSqft,27)
  assert.equal(inv!.items[0].lineAmount,2592)
  assert.equal(inv!.loadingCharge,100)
  assert.equal(inv!.transportCharge,250)
  assert.equal(inv!.unloadingCharge,75)
  assert.equal(inv!.totalAmount,3017)
  assert.equal(await stockOf(id),14)
  assert.ok((await cancelInvoice(admin,r.id,'test')).ok)
  assert.equal(await stockOf(id),20)
})
