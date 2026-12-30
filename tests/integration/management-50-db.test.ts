import assert from 'node:assert/strict'
import { after,before,test } from 'node:test'
import type { RowDataPacket } from 'mysql2/promise'
import { createAdmin,isolatedDatabase } from './harness'
import { parseManagementVoice } from '../../lib/voice/management'

type Db=Awaited<ReturnType<typeof isolatedDatabase>>
let db:Db
let owner:{adminId:number;role:string}
let categoryId:number
const methods=['cash','upi','bank','card'] as const
const categories=['किराया','बिजली','मजदूरी','परिवहन','मरम्मत','अन्य']
const one=async(sql:string,args:unknown[]=[]) => (await db.root.query<RowDataPacket[]>(sql,args))[0][0]

before(async()=>{
 db=await isolatedDatabase('management50')
 await db.ensureSchema()
 owner=await createAdmin(db.root)
 categoryId=Number((await one('SELECT id FROM product_categories ORDER BY id LIMIT 1')).id)
})
after(async()=>{if(db)await db.close()})

// Fifty synthetic shopkeeper journeys through real server methods and SQL, not browser or microphone tests.
// Each scenario receives its own stock and supplier, but uses a single disposable local database.
test('50 shopkeeper purchase, expense, report, payment replay and role scenarios',{timeout:120000},async t=>{
 const {createRetailSupplier,receiveRetailPurchase,postRetailExpense,supplierBalance}=await import('@/lib/server/retail-management')
 const {saveProduct,productInputSchema}=await import('@/lib/server/retail-products')
 const {getBusinessReport}=await import('@/lib/server/retail-reports')
 const beforeReport=await getBusinessReport('today')
 let expectedPurchase=0,expectedExpense=0,expectedPaid=0,expectedDamage=0
 for(let i=1;i<=50;i++){
  await t.test('shopkeeper '+i,async()=>{
    const name='Shopkeeper'+i,productName='Tile'+(1000+i),quantity=5+i,damaged=i%3,rate=150+i*3,paid=(i%4+1)*100,expense=50+i
    const method=methods[i%4],category=categories[i%6]
    await createRetailSupplier(owner,{name,mobile:'',address:'',gstin:''})
    const supplierId=Number((await one('SELECT id FROM retail_suppliers WHERE name=?',[name])).id)
    const p=await saveProduct(owner,null,productInputSchema.parse({categoryId,name:productName,sellingPrice:rate+100,purchasePrice:rate,pricingUnit:'box',stockQty:0,taxRatePct:0}))
    assert.ok(p.ok,JSON.stringify(p))
    const d=parseManagementVoice('खरीद '+name+' '+productName+' मात्रा '+quantity+' भाव '+rate+' खराब '+damaged+' भुगतान '+paid+' '+method,[{id:supplierId,name}],[{id:p.id,variantId:null,name:productName,hindiName:null,aliases:null,pricingUnit:'box',purchasePrice:rate}])
    assert.ok(d&&d.kind==='purchase')
    const input={supplierId:Number(d.supplierId),items:[{productId:p.id,variantId:null,unit:'box',quantity:Number(d.quantity),damaged:Number(d.damaged),rate:Number(d.rate),batch:'QA-'+i}],supplierInvoice:'QA-'+i,tax:0,transport:0,loading:0,paid:Number(d.paid),method:d.method,key:crypto.randomUUID()}
    const id=await receiveRetailPurchase(owner,input)
    assert.equal(await receiveRetailPurchase(owner,input),id)
    assert.equal(Number((await one('SELECT stock_qty FROM products WHERE id=?',[p.id])).stock_qty),quantity-damaged)
    assert.equal(await supplierBalance(supplierId),(quantity*rate-paid)*100)
    const e=parseManagementVoice('खर्च '+category+' राशि '+expense+' '+method,[],[])
    assert.ok(e&&e.kind==='expense')
    const expenseInput={category:e.category,amount:Number(e.amount),method:e.method,note:'QA '+i,key:crypto.randomUUID()}
    await postRetailExpense(owner,expenseInput)
    await postRetailExpense(owner,expenseInput)
    assert.equal(Number((await one('SELECT COUNT(*) count FROM retail_expenses WHERE idempotency_key=?',[expenseInput.key])).count),1)
    await assert.rejects(()=>postRetailExpense({...owner,role:'admin'},expenseInput))
    expectedPurchase+=quantity*rate*100;expectedExpense+=expense*100;expectedPaid+=paid*100;expectedDamage+=damaged*rate*100
  })
 }
 const report=await getBusinessReport('today')
 assert.equal(report.purchaseCount-beforeReport.purchaseCount,50)
 assert.equal(report.purchasePaise-beforeReport.purchasePaise,expectedPurchase)
 assert.equal(report.expensePaise-beforeReport.expensePaise,expectedExpense)
 assert.equal(report.supplierPaidPaise-beforeReport.supplierPaidPaise,expectedPaid)
 assert.equal(report.damagedPurchasePaise-beforeReport.damagedPurchasePaise,expectedDamage)
 assert.equal(report.supplierOutstandingPaise-beforeReport.supplierOutstandingPaise,expectedPurchase-expectedPaid)
 assert.equal(report.netMoneyMovementPaise-beforeReport.netMoneyMovementPaise,-expectedPaid-expectedExpense)
})

