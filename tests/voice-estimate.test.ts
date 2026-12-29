import test from 'node:test'
import assert from 'node:assert/strict'
import { parseBillingCommand, parseShopCommand } from '../lib/voice/commands'
import { parseHouseDescription } from '../lib/voice/house'
import { computeEstimate, computeSpace, DEFAULT_ESTIMATE_CONFIG, groutKgPerSqftFor, makeSpace, requirementFor, type EstimatorProduct } from '../lib/retail/estimate'
import type { CustomerRecord, RetailProduct } from '../lib/retail/types'

const base = {
  categoryId: null, variantId: null, unit: null, subcategory: null, material: null, colour: null, finish: null, thicknessMm: null,
  purchasePrice: 0, stockQty: 0, minStock: 0, taxRatePct: 0, imageUrl: null, textureUrl: null, description: null, rewardPoints: null,
  status: 'active' as const, piecesPerBox: null, coveragePerBoxSqft: null, tileWidthMm: null, tileHeightMm: null, variantLabel: null,
}

const PRODUCTS: RetailProduct[] = [
  {
    ...base, id: 1, name: 'Statuario White Marble', hindiName: 'व्हाइट मार्बल', aliases: 'व्हाइट मार्बल, white marble, सफेद मार्बल',
    brand: 'Rajdhani', pricingUnit: 'sqft', sellingPrice: 85, rate: 85,
  },
  {
    ...base, id: 2, name: 'Ivory Floor Tile 2x2', hindiName: 'आइवरी फ्लोर टाइल', aliases: 'दो बाई दो टाइल्स, 2x2 टाइल्स, फ्लोर टाइल',
    brand: 'Rajdhani', pricingUnit: 'box', sellingPrice: 800, rate: 800, piecesPerBox: 4, tileWidthMm: 609.6, tileHeightMm: 609.6,
  },
  {
    ...base, id: 3, name: 'Tile Adhesive 20kg', hindiName: 'टाइल एडहेसिव', aliases: 'एडहेसिव, गोंद',
    brand: 'Furbo', pricingUnit: 'bag', sellingPrice: 350, rate: 350,
  },
  {
    ...base, id: 4, name: 'Nero Black Marble', hindiName: 'ब्लैक मार्बल', aliases: 'ब्लैक मार्बल, black marble',
    brand: 'Rajdhani', pricingUnit: 'sqft', sellingPrice: 120, rate: 120,
  },
]

const CUSTOMERS: Pick<CustomerRecord, 'id' | 'name' | 'mobile'>[] = [
  { id: 11, name: 'रमेश', mobile: '9876543210' },
  { id: 12, name: 'सुरेश कुमार', mobile: '9812345678' },
]

const ctx = { products: PRODUCTS, customers: CUSTOMERS }

test('voice billing: customer, item with quantity and unit, then final bill', () => {
  const c1 = parseBillingCommand('रमेश के नाम का बिल बनाओ', ctx)
  assert.equal(c1.type, 'set_customer')
  assert.equal(c1.type === 'set_customer' && c1.customerId, 11)

  const c2 = parseBillingCommand('रमेश ने सौ स्क्वायर फीट व्हाइट मार्बल लिया है', ctx)
  assert.equal(c2.type, 'add_item')
  if (c2.type === 'add_item') {
    assert.equal(c2.productId, 1)
    assert.equal(c2.quantity, 100)
    assert.equal(c2.unit, 'sqft')
    assert.equal(c2.customerId, 11)
  }

  const c3 = parseBillingCommand('उसमें दो बाई दो वाली टाइल्स के दस बॉक्स जोड़ दो', ctx)
  assert.equal(c3.type, 'add_item')
  if (c3.type === 'add_item') {
    assert.equal(c3.productId, 2)
    assert.equal(c3.quantity, 10)
    assert.equal(c3.unit, 'box')
  }

  const c4 = parseBillingCommand('पाँच बैग टाइल एडहेसिव जोड़ दो', ctx)
  assert.equal(c4.type, 'add_item')
  if (c4.type === 'add_item') {
    assert.equal(c4.productId, 3)
    assert.equal(c4.quantity, 5)
    assert.equal(c4.unit, 'bag')
  }

  assert.equal(parseBillingCommand('दो सौ रुपये का डिस्काउंट कर दो', ctx).type, 'discount')
  const discount = parseBillingCommand('दो सौ रुपये का डिस्काउंट कर दो', ctx)
  assert.equal(discount.type === 'discount' && discount.amount, 200)

  const payment = parseBillingCommand('उसने पाँच हजार रुपये जमा किए हैं', ctx)
  assert.equal(payment.type, 'payment')
  assert.equal(payment.type === 'payment' && payment.amount, 5000)

  assert.equal(parseBillingCommand('बाकी पैसा उधार रख दो', ctx).type, 'udhar')
  assert.equal(parseBillingCommand('पिछला सामान हटा दो', ctx).type, 'remove_last')

  const qty = parseBillingCommand('मात्रा बीस बॉक्स कर दो', ctx)
  assert.equal(qty.type, 'set_quantity')
  assert.equal(qty.type === 'set_quantity' && qty.quantity, 20)
  assert.equal(qty.type === 'set_quantity' && qty.unit, 'box')

  assert.equal(parseBillingCommand('फाइनल बिल दिखाओ', ctx).type, 'finalize_bill')
})

test('voice billing: ambiguous product and ambiguous customer ask for a choice', () => {
  const ambiguous = parseBillingCommand('दस बॉक्स मार्बल जोड़ दो', ctx)
  assert.equal(ambiguous.type, 'choose_product') // two marble products match → ask with pictures
  if (ambiguous.type === 'choose_product') {
    assert.deepEqual(ambiguous.productIds.sort(), ['1', '4'])
    assert.equal(ambiguous.quantity, 10)
    assert.equal(ambiguous.unit, 'box')
  }
})

test('voice billing: two customers with the same first name are not guessed', () => {
  const dup = [{ id: 1, name: 'रमेश कुमार', mobile: '9000000001' }, { id: 2, name: 'रमेश शर्मा', mobile: '9000000002' }]
  const res = parseBillingCommand('रमेश के नाम का बिल बनाओ', { ...ctx, customers: dup })
  assert.equal(res.type, 'choose_customer')
  if (res.type === 'choose_customer') assert.deepEqual(res.customerIds.sort(), [1, 2])
})

test('voice billing: unknown new customer is offered for creation', () => {
  const res = parseBillingCommand('विनोद के नाम का बिल बनाओ', ctx)
  assert.equal(res.type, 'new_customer')
  if (res.type === 'new_customer') assert.equal(res.name, 'विनोद')
})

test('shop navigation commands from the brief', () => {
  const nav = (text: string) => {
    const c = parseShopCommand(text, ctx)
    return c.type === 'navigate' ? c.href : c.type
  }
  assert.equal(nav('नया बिल बनाओ'), '/admin/billing')
  assert.equal(nav('आज की बिक्री दिखाओ'), 'report')
  assert.equal(nav('टाइल्स का स्टॉक दिखाओ'), '/admin/inventory')
  assert.equal(nav('मकान का हिसाब लगाओ'), '/admin/estimator')
  assert.equal(nav('पुराने बिल दिखाओ'), '/admin/bills')
  assert.equal(nav('ग्राहक दिखाओ'), '/admin/customers')
  assert.equal(nav('इनाम दिखाओ'), '/admin/rewards-engine')
  const price = parseShopCommand('व्हाइट मार्बल का भाव बताओ', ctx)
  assert.equal(price.type, 'price')
  assert.equal(price.type === 'price' && price.productId, 1)
  const outstanding = parseShopCommand('रमेश का बाकी हिसाब बताओ', ctx)
  assert.equal(outstanding.type, 'outstanding')
  assert.equal(outstanding.type === 'outstanding' && outstanding.customerId, 11)
})

test('house description from the brief becomes rooms with spoken dimensions', () => {
  const text =
    'मकान चालीस फीट लंबा और पैंतालीस फीट चौड़ा है। इसमें बारह बाई बारह के दो कमरे हैं। एक दस बाई दस का कमरा है। किचन आठ बाई दस का है। दो बाथरूम हैं। पोर्च बारह बाई पंद्रह का है। सीढ़ियों की चौड़ाई चार फीट है और अठारह स्टेप हैं।'
  const result = parseHouseDescription(text)
  assert.equal(result.matched, true)
  assert.equal(result.houseLengthFt, 40)
  assert.equal(result.houseWidthFt, 45)

  const byType = (type: string) => result.spaces.filter((s) => s.type === type)
  assert.equal(byType('bedroom').length, 3)
  assert.deepEqual(byType('bedroom').slice(0, 2).map((s) => [s.lengthFt, s.widthFt, s.assumed]), [[12, 12, false], [12, 12, false]])
  assert.deepEqual([byType('bedroom')[2].lengthFt, byType('bedroom')[2].widthFt], [10, 10])
  assert.deepEqual([byType('kitchen')[0].lengthFt, byType('kitchen')[0].widthFt], [8, 10])
  assert.equal(byType('bathroom').length, 2)
  assert.equal(byType('bathroom')[0].assumed, true)
  assert.deepEqual([byType('porch')[0].lengthFt, byType('porch')[0].widthFt], [12, 15])

  const stairs = byType('staircase')
  assert.equal(stairs.length, 1)
  assert.equal(stairs[0].stairs?.widthFt, 4)
  assert.equal(stairs[0].stairs?.steps, 18)
  assert.equal(stairs[0].stairs?.risers, 19)
})

test('floor, wall, skirting and staircase calculations', () => {
  const bedroom = makeSpace('bedroom', { id: 'b1', lengthFt: 12, widthFt: 12, assumed: false })
  const plain = computeSpace(bedroom)
  assert.equal(plain.floorAreaSqft, 144)
  assert.equal(plain.skirtingRft, 48)
  assert.equal(plain.skirtingAreaSqft, 16)
  assert.equal(plain.wallNetSqft, 0)

  const tiled = makeSpace('bathroom', { id: 'b2', lengthFt: 12, widthFt: 10, assumed: false })
  tiled.wallMode = 'full'
  tiled.wallHeightFt = 10
  tiled.deductions = [{ kind: 'door', widthFt: 3, heightFt: 7, count: 1 }]
  tiled.skirting = false
  const bath = computeSpace(tiled)
  assert.equal(bath.wallGrossSqft, 440)
  assert.equal(bath.wallDeductionSqft, 21)
  assert.equal(bath.wallNetSqft, 419)

  // A door cannot make the wall area negative.
  tiled.deductions = [{ kind: 'door', widthFt: 20, heightFt: 20, count: 3 }]
  assert.equal(computeSpace(tiled).wallNetSqft, 0)

  const stair = makeSpace('staircase', { id: 's1' })
  stair.stairs = { ...stair.stairs!, widthFt: 4, steps: 18, risers: 19, treadDepthFt: 1, riserHeightFt: 0.67 }
  const st = computeSpace(stair)
  const tread = st.lines.find((l) => l.surface === 'tread')!
  const riser = st.lines.find((l) => l.surface === 'riser')!
  assert.equal(tread.areaSqft, 72)
  assert.ok(Math.abs(riser.areaSqft - 50.92) < 1e-9)
})

test('material requirement: wastage, box rounding, pieces and cost', () => {
  const tile: EstimatorProduct = { id: 2, name: '2x2 Tile', pricingUnit: 'box', sellingPrice: 800, piecesPerBox: 4, tileWidthMm: 609.6, tileHeightMm: 609.6 }
  const marble: EstimatorProduct = { id: 1, name: 'Marble', pricingUnit: 'sqft', sellingPrice: 85 }

  const r1 = requirementFor({ areaSqft: 100 }, marble, 8)
  assert.equal(r1.pricingQty, 108)
  assert.equal(r1.amountPaise, 918000)

  const r2 = requirementFor({ areaSqft: 144 }, tile, 0)
  assert.equal(r2.pricingQty, 9)
  assert.equal(r2.pieces, 36)
  assert.equal(r2.amountPaise, 720000)

  const r3 = requirementFor({ areaSqft: 144 }, tile, 5)
  assert.equal(r3.pricingQty, 10) // 151.2 sq ft → 9.45 boxes → 10 boxes
  assert.equal(r3.pieces, 40)
  assert.equal(r3.amountPaise, 800000)

  const r4 = requirementFor({ areaSqft: 100 }, { id: 5, name: 'No packing', pricingUnit: 'box', sellingPrice: 500 }, 5)
  assert.equal(r4.ok, false)
})

test('estimate consolidation adds adhesive and grout and totals the cost', () => {
  const products: EstimatorProduct[] = [
    { id: 1, name: 'Statuario White Marble', pricingUnit: 'sqft', sellingPrice: 85 },
    { id: 2, name: 'Ivory Floor Tile 2x2', pricingUnit: 'box', sellingPrice: 800, piecesPerBox: 4, tileWidthMm: 609.6, tileHeightMm: 609.6 },
    { id: 3, name: 'Tile Adhesive 20kg', pricingUnit: 'bag', sellingPrice: 350 },
  ]
  const room = makeSpace('bedroom', { id: 'r1', name: 'कमरा 1', lengthFt: 12, widthFt: 12, assumed: false })
  room.floorProductId = 2
  room.skirting = false
  const kitchen = makeSpace('kitchen', { id: 'r2', name: 'रसोई', lengthFt: 8, widthFt: 10, assumed: false })
  kitchen.floorProductId = 1
  kitchen.wallMode = 'none'
  kitchen.counter = false
  kitchen.backsplash = false
  kitchen.skirting = false

  const result = computeEstimate([room, kitchen], products, { ...DEFAULT_ESTIMATE_CONFIG, wastagePct: 0, adhesiveProductId: 3 })
  assert.equal(result.totals.floorAreaSqft, 144 + 80)
  const tileGroup = result.materials.find((m) => m.productId === 2)!
  assert.equal(tileGroup.pricingQty, 9)
  assert.equal(tileGroup.amountPaise, 720000)
  const marbleGroup = result.materials.find((m) => m.productId === 1)!
  assert.equal(marbleGroup.pricingQty, 80)
  assert.equal(marbleGroup.amountPaise, 680000)

  const adhesive = result.extras.find((e) => e.key === 'adhesive')!
  assert.equal(adhesive.quantity, Math.ceil(224 / 32.29))
  assert.equal(adhesive.amountPaise, adhesive.quantity * 35000)
  const grout = result.extras.find((e) => e.key === 'grout')!
  // The tile's joints follow its 2×2 ft size; the marble has no saved size, so it uses the fallback rate.
  assert.equal(grout.quantity, Math.ceil(144 * groutKgPerSqftFor(products[1], DEFAULT_ESTIMATE_CONFIG) + 80 * 0.035))
  assert.equal(result.totals.totalCostPaise, 720000 + 680000 + adhesive.amountPaise)
  assert.ok(result.warnings.length > 0)
})

test('shop voice: questions are answered, changes to stock or money are only proposed', () => {
  const type = (text: string) => parseShopCommand(text, ctx)
  assert.deepEqual(type('आज की बिक्री दिखाओ'), { type: 'report', question: 'sales', period: 'today', say: 'देख रहे हैं' })
  const profit = type('इस महीने कितना मुनाफ़ा हुआ?')
  assert.ok(profit.type === 'report' && profit.question === 'profit' && profit.period === 'month')
  const low = type('क्या खत्म हो गया?')
  assert.ok(low.type === 'report' && low.question === 'low_stock')
  const add = type('टाइल एडहेसिव के बीस बैग आए')
  assert.ok(add.type === 'stock_change' && add.productId === 3 && add.mode === 'add' && add.quantity === 20 && add.unit === 'bag')
  const broke = type('आइवरी फ्लोर टाइल के दो बॉक्स टूट गए')
  assert.ok(broke.type === 'stock_change' && broke.productId === 2 && broke.mode === 'remove' && broke.quantity === 2)
  const upi = type('रमेश से पांच हजार रुपये UPI से मिले')
  assert.ok(upi.type === 'record_payment' && upi.method === 'upi' && upi.amount === 5000)
  assert.equal(type('रमेश ने पाँच हजार जमा किए').type, 'unknown')
  const paid = type('रमेश ने पाँच हजार नकद जमा किए')
  assert.ok(paid.type === 'record_payment' && paid.customerId === 11 && paid.amount === 5000 && paid.method === 'cash')
  assert.equal(type('रमेश का कितना बाकी है').type, 'outstanding')
  // An unclear product is never guessed.
  assert.equal(type('मार्बल दस आया').type, 'unknown')
  assert.equal(type('कल की बिक्री').type, 'unknown')
})


test('shopkeeper audit: Hinglish footprint, room correction, counts, and stairs', () => {
  const house = parseHouseDescription('40 by 45 ka makaan. 12 by 12 ka room aur 10 by 10 ka room.')
  assert.deepEqual([house.houseLengthFt, house.houseWidthFt], [40,45])
  assert.equal(house.spaces.length,2)
  const stairs = parseHouseDescription('ग्राउंड फ्लोर सीढ़ी 4 फीट चौड़ी 16 स्टेप। पहली मंजिल सीढ़ी 3 फीट चौड़ी 12 स्टेप।')
  assert.equal(stairs.spaces.length,2)
  assert.deepEqual(stairs.spaces.map(s => [s.floorNo,s.stairs?.widthFt,s.stairs?.steps]),[[0,4,16],[1,3,12]])
  const corrected = parseHouseDescription('कमरा 12 बाई 12 नहीं 10 बाई 12 है')
  assert.deepEqual(corrected.spaces.map(s=>[s.lengthFt,s.widthFt]),[[10,12]])
  const regional = parseHouseDescription('rasoni 8 by 10 aur bathroom 6 by 8')
  assert.deepEqual(regional.spaces.map(s=>[s.lengthFt,s.widthFt]),[[8,10],[6,8]])
  assert.equal(parseHouseDescription('21 कमरे 10 बाई 10').spaces.length,21)
  const detailed = parseHouseDescription('सीढ़ी चार फुट चौड़ी 16 स्टेप, पायदान 11 इंच, ऊँचाई 7 इंच').spaces[0].stairs!
  assert.equal(detailed.widthFt,4)
  assert.equal(detailed.steps,16)
  assert.equal(detailed.treadDepthFt,11/12)
  assert.equal(detailed.riserHeightFt,7/12)
  assert.ok(parseHouseDescription('बाथरूम 6 बाई 8 और टॉयलेट 4 बाई 5').spaces.every(s=>s.assumed))
})
