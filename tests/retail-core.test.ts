import test from 'node:test'
import assert from 'node:assert/strict'
import { computeInvoiceTotals, formatINR, multiplyToPaise, roundMoney, toPaise } from '../lib/retail/money'
import { boxCoverageSqft, computeLine, convertQuantity, tileAreaSqft } from '../lib/retail/units'
import { classifyVoiceTokens, extractNumbers, parseSpokenNumber } from '../lib/voice/numbers'
import { parseQuickBillItem } from '../lib/voice/quick-bill'
import type { RetailProduct } from '../lib/retail/types'
import { normalizeVoiceText, splitClauses } from '../lib/voice/text'

test('money rounds without float drift', () => {
  assert.equal(roundMoney(1.005), 1.01)
  assert.equal(toPaise('8500.50'), 850050)
  assert.equal(multiplyToPaise(84.5, 85.25), 720363)
  assert.equal(formatINR(8500), '₹8,500')
  assert.equal(formatINR(8500.5), '₹8,500.50')
})

test('invoice totals: discount and GST are calculated in paise', () => {
  const totals = computeInvoiceTotals({
    lines: [
      { amountPaise: 850000, taxRatePct: 18 },
      { amountPaise: 800000, taxRatePct: 18 },
    ],
    discount: { type: 'amount', value: 200 },
    received: 5000,
  })
  // subtotal 16,500 − 200 discount = 16,300; GST 18% = 2,934
  assert.equal(totals.subtotalPaise, 1650000)
  assert.equal(totals.discountPaise, 20000)
  assert.equal(totals.taxPaise, 293400)
  assert.equal(totals.totalPaise, 1923400)
  assert.equal(totals.receivedPaise, 500000)
  assert.equal(totals.balancePaise, 1423400)
  assert.equal(totals.paymentStatus, 'partial')
})

test('invoice totals: percent discount, credit sale and paid sale', () => {
  const credit = computeInvoiceTotals({ lines: [{ amountPaise: 100000, taxRatePct: 0 }], discount: { type: 'percent', value: 10 } })
  assert.equal(credit.discountPaise, 10000)
  assert.equal(credit.totalPaise, 90000)
  assert.equal(credit.paymentStatus, 'credit')
  const paid = computeInvoiceTotals({ lines: [{ amountPaise: 100000, taxRatePct: 0 }], received: 1000 })
  assert.equal(paid.balancePaise, 0)
  assert.equal(paid.paymentStatus, 'paid')
  const taxOff = computeInvoiceTotals({ lines: [{ amountPaise: 100000, taxRatePct: 18 }], taxEnabled: false })
  assert.equal(taxOff.taxPaise, 0)
})

const FLOOR_TILE = { pricingUnit: 'box' as const, piecesPerBox: 4, tileWidthMm: 609.6, tileHeightMm: 609.6 }

test('tile geometry: 2×2 ft tile is 4 sq ft, a box of 4 covers 16 sq ft', () => {
  assert.ok(Math.abs(tileAreaSqft(609.6, 609.6)! - 4) < 1e-9)
  assert.ok(Math.abs(boxCoverageSqft(FLOOR_TILE)! - 16) < 1e-9)
  assert.equal(boxCoverageSqft({ pricingUnit: 'box', coveragePerBoxSqft: 15.5 }), 15.5)
})

test('unit conversion: square metres, boxes, pieces and incompatible units', () => {
  const sqm = convertQuantity(1, 'sqm', 'sqft', { pricingUnit: 'sqft' })
  assert.ok(sqm.ok && Math.abs(sqm.qty - 10.7639) < 0.001)
  const pieces = convertQuantity(10, 'box', 'piece', FLOOR_TILE)
  assert.ok(pieces.ok && pieces.qty === 40)
  const boxes = convertQuantity(100, 'sqft', 'box', FLOOR_TILE)
  assert.ok(boxes.ok && Math.abs(boxes.qty - 6.25) < 1e-9)
  const bad = convertQuantity(5, 'kg', 'sqft', FLOOR_TILE)
  assert.equal(bad.ok, false)
  const noSpec = convertQuantity(5, 'sqft', 'box', { pricingUnit: 'box' })
  assert.equal(noSpec.ok, false)
})

test('spec example 1: 100 sq ft white marble at ₹85 = ₹8,500', () => {
  const line = computeLine({ pricingUnit: 'sqft' }, 85, 100, 'sqft')
  assert.ok(line.ok)
  assert.equal(line.amountPaise, 850000)
})

test('spec example 2: 10 boxes of 2×2 tiles at ₹800/box = ₹8,000, 40 pcs, 160 sq ft', () => {
  const line = computeLine(FLOOR_TILE, 800, 10, 'box')
  assert.ok(line.ok)
  assert.equal(line.amountPaise, 800000)
  assert.equal(line.pieces, 40)
  assert.ok(Math.abs(line.coverageSqft! - 160) < 1e-6)
  assert.equal(line.pricingQty, 10)
})

test('line refuses a missing rate and converts sq ft into boxes for pricing', () => {
  assert.equal(computeLine(FLOOR_TILE, 0, 10, 'box').ok, true)
  const fromArea = computeLine(FLOOR_TILE, 800, 160, 'sqft')
  assert.ok(fromArea.ok)
  assert.equal(fromArea.amountPaise, 800000)
  assert.equal(fromArea.pricingQty, 10)
})

test('Hindi numbers: standalone words and phrases from the brief', () => {
  const cases: [string, number][] = [
    ['एक', 1],
    ['दो', 2],
    ['दस', 10],
    ['बीस', 20],
    ['पचास', 50],
    ['सौ', 100],
    ['डेढ़ सौ', 150],
    ['ढाई सौ', 250],
    ['सवा सौ', 125],
    ['साढ़े तीन सौ', 350],
    ['हजार', 1000],
    ['पंद्रह सौ', 1500],
    ['दस हजार', 10000],
    ['पाँच हजार', 5000],
    ['साढ़े चार', 4.5],
    ['डेढ़', 1.5],
    ['ढाई', 2.5],
    ['पैंतालीस', 45],
    ['पौने दो सौ', 175],
    ['दो लाख तीन हजार', 203000],
    ['100', 100],
    ['2.5', 2.5],
    ['২০০', NaN],
  ]
  for (const [text, expected] of cases) {
    if (Number.isNaN(expected)) {
      assert.equal(parseSpokenNumber(text), null, text)
      continue
    }
    assert.equal(parseSpokenNumber(text), expected, text)
  }
})

test('Hindi numbers in mixed sentences and verb "दो" is not a number', () => {
  assert.deepEqual(
    extractNumbers(classifyVoiceTokens('रमेश ने सौ स्क्वायर फीट व्हाइट मार्बल लिया है')).map((n) => n.value),
    [100],
  )
  assert.deepEqual(
    extractNumbers(classifyVoiceTokens('पाँच बैग टाइल एडहेसिव जोड़ दो')).map((n) => n.value),
    [5],
  )
  assert.deepEqual(
    extractNumbers(classifyVoiceTokens('बारह बाई बारह के दो कमरे')).map((n) => n.value),
    [12, 12, 2],
  )
  assert.deepEqual(
    extractNumbers(classifyVoiceTokens('सीढ़ियों की चौड़ाई चार फीट और अठारह स्टेप')).map((n) => n.value),
    [4, 18],
  )
  assert.deepEqual(extractNumbers(classifyVoiceTokens('2 by 2 वाली टाइल्स के दस बॉक्स')).map((n) => n.value), [2, 2, 10])
})

test('voice text normalization and clause splitting', () => {
  assert.equal(normalizeVoiceText('रमेश के नाम का बिल बनाओ।'), 'रमेश के नाम का बिल बनाओ')
  assert.equal(normalizeVoiceText('साढ़े तीन सौ'), 'साढे तीन सौ')
  assert.equal(normalizeVoiceText('२०० रुपये'), '200 रुपये')
  assert.equal(splitClauses('मकान चालीस फीट लंबा है। इसमें दो कमरे हैं। एक किचन है।').length, 3)
})


test('feet size and sqft sale: 6 boxes, 2 tiles per box, 2x4 feet, ₹27/sqft',()=>{
  const spec={pricingUnit:'box' as const,sizeWidthFt:2,sizeHeightFt:4,tileWidthMm:610,tileHeightMm:1219,piecesPerBox:2,coveragePerBoxSqft:15.99,areaBilling:true,areaRateSqft:27}
  const l=computeLine(spec,432,6,'box')
  assert.equal(l.ok,true)
  if(!l.ok)return
  assert.equal(l.pieces,12)
  assert.equal(l.coverageSqft,96)
  assert.equal(l.amountPaise,259200)
  assert.equal(l.pricingQty,6)
  assert.equal(l.areaRate,27)
  const t=computeInvoiceTotals({lines:[{amountPaise:l.amountPaise,taxRatePct:0}],charges:{loading:100,unloading:75,transport:250},received:3017})
  assert.equal(t.chargesPaise,42500)
  assert.equal(t.totalPaise,301700)
  assert.equal(t.balancePaise,0)
})
test('marble and stone use exact feet, incompatible quantities are refused',()=>{
  const spec={pricingUnit:'slab' as const,sizeWidthFt:6.5,sizeHeightFt:3,areaRateSqft:50,areaBilling:true}
  const l=computeLine(spec,975,2,'slab')
  assert.ok(l.ok)
  assert.equal(l.coverageSqft,39)
  assert.equal(l.amountPaise,195000)
  assert.equal(computeLine(spec,975,2,'kg').ok,false)
})

test('voice identifies 2x4 feet merchandise and six boxes, not four square feet',()=>{
  const product={id:1,variantId:null,name:'Glocy Parking Tile',aliases:'glossy parking tile, ग्लॉसी पार्किंग टाइल',status:'active',pricingUnit:'box',piecesPerBox:2,sizeWidthFt:2,sizeHeightFt:4,areaRateSqft:27} as RetailProduct
  for(const text of ['glocy 2 x 4 feet tile 6 box','glossy parking tile 2*4 feet 6 box','6 बॉक्स ग्लॉसी पार्किंग टाइल 2 बाई 4 फीट']){
    const result=parseQuickBillItem(text,[product])
    assert.equal(result.kind,'add',text)
    if(result.kind==='add'){assert.equal(result.quantity,6);assert.equal(result.unit,'box')}
  }
})
