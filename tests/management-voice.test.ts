import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseManagementVoice } from '../lib/voice/management'

const products=Array.from({length:25},(_,i)=>({id:i+1,variantId:null,name:'Tile'+(i+101),hindiName:null,aliases:null,pricingUnit:'box',purchasePrice:300+i*10}))
const suppliers=Array.from({length:25},(_,i)=>({id:i+1,name:'Supplier'+(i+101)}))
const categories=['किराया','बिजली','मजदूरी','परिवहन','मरम्मत']
const methods=['cash','upi','bank','card'] as const
for(let i=0;i<25;i++){
  test('simulated shopkeeper purchase '+(i+1),()=>{
    const p=products[i],s=suppliers[i],quantity=i+2,rate=p.purchasePrice,paid=i*10
    const d=parseManagementVoice('खरीद '+s.name+' '+p.name+' मात्रा '+quantity+' भाव '+rate+' खराब 1 भुगतान '+paid+' '+methods[i%4],suppliers,products)
    assert.ok(d);assert.equal(d.kind,'purchase');assert.equal(d.productKey,p.id+':0:box')
    assert.equal(d.supplierId,String(s.id));assert.equal(d.quantity,String(quantity));assert.equal(d.rate,String(rate));assert.equal(d.paid,String(paid));assert.equal(d.damaged,'1');assert.equal(d.method,methods[i%4])
  })
  test('simulated shopkeeper expense '+(i+26),()=>{
    const amount=125.5+i*25
    const d=parseManagementVoice('खर्च '+categories[i%5]+' राशि '+amount+' '+methods[i%4],suppliers,products)
    assert.ok(d);assert.equal(d.kind,'expense');assert.equal(d.category,categories[i%5]);assert.equal(d.amount,String(amount));assert.equal(d.method,methods[i%4])
  })
}
test('ambiguous product and conflicting payment methods are left unselected',()=>{
 const d=parseManagementVoice('purchase tile101 quantity 5 rate 500 cash upi',suppliers,[...products,{...products[0],id:99}])
 assert.ok(d);assert.equal(d.productKey,'');assert.equal(d.method,'')
})
test('spoken Hindi amount, catalog price and product code not quantity',()=>{
 const e=parseManagementVoice('खर्च बिजली राशि पांच सौ नकद',suppliers,products)
 assert.equal(e?.amount,'500')
 const d=parseManagementVoice('खरीद Supplier101 Tile101 नकद',suppliers,products)
 assert.equal(d?.quantity,'');assert.equal(d?.rate,'300')
})
test('negative or mixed intent refused',()=>{
 assert.equal(parseManagementVoice('खर्च बिजली -500 नकद',suppliers,products),null)
 assert.equal(parseManagementVoice('खरीद खर्च मात्रा 4',suppliers,products),null)
})
test('Hindi thousands separator, compact product codes and ambiguous amounts',()=>{
 assert.equal(parseManagementVoice('खर्च बिजली राशि १,२०० नकद',suppliers,products)?.amount,'1200')
 assert.equal(parseManagementVoice('खर्च बिजली राशि 500 600 नकद',suppliers,products)?.amount,'')
 assert.equal(parseManagementVoice('खर्च बिजली -५०० नकद',suppliers,products),null)
 assert.equal(parseManagementVoice('खरीद Supplier101 Tile 101 मात्रा 4 भाव 500 600 नकद',suppliers,products)?.productKey,'1:0:box')
 assert.equal(parseManagementVoice('खरीद Supplier101 Tile 101 मात्रा 4 भाव 500 600 नकद',suppliers,products)?.rate,'')
})

