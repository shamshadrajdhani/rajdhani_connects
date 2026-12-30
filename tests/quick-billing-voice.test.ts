import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { RetailProduct, PricingUnit } from '../lib/retail/types'
import { parseQuickBillItem, matchQuickProduct } from '../lib/voice/quick-bill'
import { computeLine } from '../lib/retail/units'
import { parseBillingCommand } from '../lib/voice/commands'

const specs: { name:string; unit:PricingUnit; names:string[] }[]=[
 {name:'Glocy Parking Tile',unit:'box',names:['Glocy Parking Tile','Glossy Parking Tile','ग्लॉसी पार्किंग टाइल','ग्लोसी पार्किंग टाइल','glosy parking tiles']},
 {name:'Epoxy05',unit:'kg',names:['Epoxy05','epoxy 05','एपॉक्सी ०५','एपॉक्सी जीरो फाइव','epoxy zero five']},
 {name:'Epoxy06',unit:'kg',names:['Epoxy06','epoxy 06','एपॉक्सी ०६','एपॉक्सी जीरो सिक्स','epoxy zero six']},
 {name:'White Marble',unit:'sqft',names:['White Marble','white marbel','व्हाइट मार्बल','वाइट मार्बल','white marble']},
 {name:'Black Granite',unit:'sqft',names:['Black Granite','black granit','ब्लैक ग्रेनाइट','ब्लेक ग्रेनाइट','black granite']},
 {name:'Matte Floor Tile',unit:'box',names:['Matte Floor Tile','Matt Floor Tile','मैट फ्लोर टाइल','मेट फ्लोर टाइल','mat floor tile']},
 {name:'Ceramic Wall Tile',unit:'box',names:['Ceramic Wall Tile','ceramik wall tile','सेरामिक वॉल टाइल','सिरेमिक वाल टाइल','ceramic wall tile']},
 {name:'Tile Adhesive',unit:'bag',names:['Tile Adhesive','tile adhesiv','टाइल एडहेसिव','टाइल अधेसिव','tile adhesive']},
 {name:'Ivory Sink',unit:'piece',names:['Ivory Sink','ivori sink','आइवरी सिंक','आइवरी सिंग','ivory sink']},
 {name:'Quartz Slab',unit:'slab',names:['Quartz Slab','quartz slab','क्वार्ट्ज स्लैब','क्वार्त्ज स्लैब','quarts slab']},
]
const products:RetailProduct[]=specs.map((s,i)=>({
 id:i+1,variantId:null,categoryId:1,name:s.name,hindiName:null,aliases:null,brand:null,unit:null,subcategory:null,material:null,colour:null,finish:null,thicknessMm:null,purchasePrice:100,sellingPrice:800,rate:800,pricingUnit:s.unit,piecesPerBox:s.unit==='box'?4:null,coveragePerBoxSqft:s.unit==='box'?16:null,tileWidthMm:null,tileHeightMm:null,stockQty:1000,minStock:0,taxRatePct:0,imageUrl:null,textureUrl:null,description:null,rewardPoints:null,status:'active'
}))
const unitLabel:Record<string,[string,string]>={box:['box','बॉक्स'],kg:['kg','किलो'],sqft:['sq ft','स्क्वायर फीट'],bag:['bag','बैग'],piece:['piece','पीस'],slab:['slab','स्लैब']}
const patterns:((name:string,en:string,hi:string)=>[string,number])[]=[
 (n,e)=>['4 '+e+' '+n,4],(n,e,h)=>['चार '+h+' '+n,4],(n,e)=>['four '+e+' '+n,4],(n,e)=>['chaar '+e+' '+n,4],
 (n,e)=>[n+' 7 '+e,7],(n,e,h)=>[n+' सात '+h,7],(n,e)=>['please 12 '+e+' '+n,12],(n,e,h)=>['भैया दो '+h+' '+n,2],
 (n,e)=>['3.5 '+e+' '+n,3.5],(n,e,h)=>['साढ़े तीन '+h+' '+n,3.5]
]
test('500 synthetic Hindi/Hinglish/English transcript scenarios, compared to the previous billing parser',()=>{
 let oldPassed=0,passed=0,wrong=0;const failures:string[]=[]
 for(let i=0;i<specs.length;i++)for(const n of specs[i].names)for(const pattern of patterns){
   const [raw,qty]=pattern(n,...unitLabel[specs[i].unit])
   const prior=parseBillingCommand(raw,{products,customers:[]})
   if(prior.type==='add_item'&&prior.productId===i+1&&prior.quantity===qty&&prior.unit===specs[i].unit)oldPassed++
   const got=parseQuickBillItem(raw,products)
   if(got.kind==='add'&&got.product.id===i+1&&got.quantity===qty&&got.unit===specs[i].unit)passed++
   else {if(got.kind==='add')wrong++;failures.push(raw+' => '+(got.kind==='add'?got.product.name+' '+got.quantity+' '+got.unit:got.kind))}
 }
 console.log(JSON.stringify({total:500,previousCorrect:oldPassed,newCorrect:passed,wrongAutoAdds:wrong,failures}))
 assert.equal(wrong,0,'never silently add a wrong product or quantity')
 assert.equal(passed,500,failures.join('\n'))
})
test('SKU alone is not a quantity, unknown SKU never falls back, similar SKUs require confirmation',()=>{
 assert.equal(parseQuickBillItem('Epoxy05', products).kind,'choose')
 assert.equal(parseQuickBillItem('4 kg Epoxy07', products).kind,'unknown')
 const ambiguous=parseQuickBillItem('चार किलो epoxy',products)
 assert.equal(ambiguous.kind,'choose')
 assert.equal(matchQuickProduct('epoxy06',products).product?.id,3)
 const parking=parseQuickBillItem('4 box glocy parking tile',products)
 assert.equal(parking.kind,'add')
 if(parking.kind==='add'){
   const line=computeLine(parking.product,parking.product.sellingPrice,parking.quantity,parking.unit)
   assert.ok(line.ok);assert.equal(line.amountPaise,320000);assert.equal(line.coverageSqft,64);assert.equal(line.pieces,16)
 }
})

test('explicit dimensions, spoken hundreds, unknown sizes and negative quantities',()=>{
 const tile={...products[0],tileWidthMm:600,tileHeightMm:600}
 const got=parseQuickBillItem('4 box 2 by 2 glossy parking tile',[tile])
 assert.equal(got.kind,'add')
 assert.equal(parseQuickBillItem('4 box 4 by 4 glossy parking tile',[tile]).kind,'unknown')
 const marble=parseQuickBillItem('एक सौ स्क्वायर फीट व्हाइट मार्बल',products)
 assert.equal(marble.kind,'add')
 if(marble.kind==='add')assert.equal(marble.quantity,100)
 assert.equal(parseQuickBillItem('-4 box glocy parking tile',products).kind,'unknown')
})
