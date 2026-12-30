import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { RowDataPacket } from 'mysql2/promise'
import { makeSpace } from '@/lib/retail/estimate'
import { createAdmin, isolatedDatabase } from './harness'

let db: Awaited<ReturnType<typeof isolatedDatabase>>
let admin: { adminId: number; role: string }
let tile = 0, glue = 0, customerId = 0
const stock = async (id: number) => Number((await db.root.query<RowDataPacket[]>('SELECT stock_qty q FROM products WHERE id=?', [id]))[0][0].q)

before(async () => {
  db = await isolatedDatabase('estimator')
  await db.ensureSchema()
  admin = await createAdmin(db.root)
  const categoryId = Number((await db.root.query<RowDataPacket[]>('SELECT id FROM product_categories LIMIT 1'))[0][0].id)
  const { saveProduct, productInputSchema } = await import('@/lib/server/retail-products')
  const add = async (p: object) => { const r = await saveProduct(admin, null, productInputSchema.parse({ categoryId, purchasePrice: 0, taxRatePct: 0, ...p })); assert.ok(r.ok); return r.id }
  tile = await add({ name: 'Est Tile', sellingPrice: 800, pricingUnit: 'box', piecesPerBox: 4, coveragePerBoxSqft: 16, stockQty: 100 })
  glue = await add({ name: 'Est Glue', sellingPrice: 10, pricingUnit: 'kg', stockQty: 1000 })
  const { saveCustomer } = await import('@/lib/server/customers')
  const c = await saveCustomer(admin, null, { name: 'गीता', mobile: null, address: null, notes: null, photoUrl: null })
  assert.ok(c.ok); customerId = c.id
})
after(async () => { await db.close() })

test('quotation keeps its own settings, touches no stock, and becomes exactly one bill', async () => {
  const { saveHouseProject, getHouseProject, convertProjectToInvoice } = await import('@/lib/server/estimator')
  const { getInvoice } = await import('@/lib/server/billing')
  const room = { ...makeSpace('bedroom', { id: 'r', lengthFt: 16, widthFt: 10 }), floorProductId: tile, skirting: false, floorNo: 1, sections: [{ kind: 'cut', lengthFt: 4, widthFt: 4 }] }
  const saved = await saveHouseProject(admin, { title: 'गीता का मकान', customerId, wastagePct: 0, spaces: [room], status: 'quotation', config: { adhesiveProductId: glue, adhesiveBagCoverageSqft: 50 } })
  assert.ok(saved.ok, JSON.stringify(saved))
  const project = (await getHouseProject(saved.id))!
  // 160 − 16 = 144 sq ft → 9 boxes = 7200; 144 / 50 → 3 bags × 20 kg × ₹10 = 600
  assert.equal(project.totalAmount, 7800)
  assert.equal(project.spaces[0].floorNo, 1)
  assert.equal(await stock(tile), 100)
  const wrong = await convertProjectToInvoice(admin, saved.id, { expectedTotalPaise: 1 })
  assert.equal(wrong.ok, false)
  assert.equal(await stock(tile), 100)
  const bills = await Promise.all([1, 2].map(() => convertProjectToInvoice(admin, saved.id, { expectedTotalPaise: 780000 })))
  assert.ok(bills.every((b) => b.ok), JSON.stringify(bills))
  assert.equal(new Set(bills.map((b) => b.ok && b.invoiceId)).size, 1)
  assert.equal((await getInvoice(bills[0].ok ? bills[0].invoiceId : 0))!.totalAmount, 7800)
  assert.equal(await stock(tile), 91)
  assert.equal(await stock(glue), 940)
  assert.equal((await saveHouseProject(admin, { id: saved.id, title: 'x', spaces: [room], customerId })).ok, false)
})


test('issued quotation revisions are immutable, sequential and safe under simultaneous edits', async () => {
  const { saveHouseProject, getHouseProject, listHouseProjectHistory, convertProjectToInvoice } = await import('@/lib/server/estimator')
  const room = { ...makeSpace('bedroom', { id: 'revision', lengthFt: 16, widthFt: 10 }), floorProductId: tile, skirting: false }
  const original = await saveHouseProject(admin, { title: 'Original quote', customerId, wastagePct: 0, spaces: [room], status: 'quotation', config: { adhesiveProductId: null, groutProductId: null } })
  assert.ok(original.ok)
  const before = (await getHouseProject(original.id))!
  assert.equal(before.revisionNo, 1)
  assert.ok(before.snapshotVerified)
  const inventoryBefore = await stock(tile)
  const blocked = await saveHouseProject(admin, { id: original.id, title: 'Overwrite attempt', spaces: [room], customerId, status: 'draft' })
  assert.equal(blocked.ok, false)
  // Rate change must never change the print history of the issued quotation.
  await db.root.execute('UPDATE products SET selling_price=900 WHERE id=?', [tile])
  try {
    const revised = await Promise.all(['Revision A', 'Revision B'].map(title=>saveHouseProject(admin, { id: original.id, reviseIssued: true, title, customerId, wastagePct: 0, spaces: [room], status: 'quotation', config: { adhesiveProductId: null, groutProductId: null } })))
    const success = revised.filter(r=>r.ok)
    assert.equal(success.length, 1, JSON.stringify(revised))
    const child = success[0]
    assert.ok(child.ok)
    assert.notEqual(child.id, original.id)
    const old = (await getHouseProject(original.id))!
    const next = (await getHouseProject(child.id))!
    assert.equal(old.title, before.title)
    assert.deepEqual(old.result, before.result)
    assert.equal(old.totalAmount, before.totalAmount)
    assert.equal(next.revisionNo, 2)
    assert.equal(next.rootId, original.id)
    assert.equal(old.latestId, child.id)
    assert.ok(next.totalAmount > old.totalAmount)
    assert.equal((await listHouseProjectHistory(original.id)).length, 2)
    assert.equal(await stock(tile), inventoryBefore)
    assert.equal((await convertProjectToInvoice(admin, original.id, { expectedTotalPaise: old.result.totals.totalCostPaise })).ok, false)
    assert.equal(await stock(tile), inventoryBefore)
    const invoices = await Promise.all([1,2].map(()=>convertProjectToInvoice(admin, child.id, { expectedTotalPaise: next.result.totals.totalCostPaise })))
    assert.ok(invoices.every(r=>r.ok), JSON.stringify(invoices))
    assert.equal(new Set(invoices.map(r=>r.ok && r.invoiceId)).size, 1)
    assert.equal((await getHouseProject(child.id))!.status, 'converted')
    assert.equal((await getHouseProject(original.id))!.status, 'quotation')
    assert.equal((await saveHouseProject(admin, { id: child.id, reviseIssued: true, title: 'Converted revision', customerId, spaces: [room], status: 'quotation' })).ok, false)
  } finally {
    await db.root.execute('UPDATE products SET selling_price=800 WHERE id=?', [tile])
  }
})

test('revision racing invoice conversion yields one valid state, never both', async () => {
  const { saveHouseProject, getHouseProject, listHouseProjectHistory, convertProjectToInvoice } = await import('@/lib/server/estimator')
  const room = { ...makeSpace('bedroom', { id: 'race', lengthFt: 4, widthFt: 4 }), floorProductId: tile, skirting: false }
  const input = { title: 'Race quote', customerId, wastagePct: 0, spaces: [room], status: 'quotation', config: { adhesiveProductId: null, groutProductId: null } }
  const saved = await saveHouseProject(admin, input)
  assert.ok(saved.ok)
  const [revision, bill] = await Promise.all([
    saveHouseProject(admin, { ...input, id: saved.id, reviseIssued: true, title: 'Revised' }),
    convertProjectToInvoice(admin, saved.id, { expectedTotalPaise: saved.totalPaise }),
  ])
  assert.notEqual(revision.ok, bill.ok, JSON.stringify({ revision, bill }))
  const project = (await getHouseProject(saved.id))!
  const history = await listHouseProjectHistory(saved.id)
  if (revision.ok) {
    assert.equal(project.status, 'quotation')
    assert.equal(history.length, 2)
    assert.equal(project.latestId, revision.id)
  } else {
    assert.equal(project.status, 'converted')
    assert.equal(history.length, 1)
  }
})

