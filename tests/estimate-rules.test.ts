import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBudgetOptions, computeEstimate, computeSpace, DEFAULT_ESTIMATE_CONFIG, groutKgPerSqftFor, makeSpace, type OptionProduct } from '@/lib/retail/estimate'
import { parseHouseDescription } from '@/lib/voice/house'

const cfg = { ...DEFAULT_ESTIMATE_CONFIG, wastagePct: 0 }
const tile: OptionProduct = { id: 2, name: 'Floor Tile', categoryName: 'Tiles', pricingUnit: 'box', sellingPrice: 800, piecesPerBox: 4, coveragePerBoxSqft: 16, tileWidthMm: 600, tileHeightMm: 600, thicknessMm: 9 }
const marble: OptionProduct = { id: 1, name: 'White Marble', categoryName: 'Marble', pricingUnit: 'sqft', sellingPrice: 85 }

// Exactly what a phone returns: no punctuation at all.
const BRIEF = 'मकान चालीस फीट लंबा और पैंतालीस फीट चौड़ा है इसमें बारह बाई बारह के दो कमरे हैं एक दस बाई दस का कमरा है किचन आठ बाई दस का है दो बाथरूम हैं पोर्च बारह बाई पंद्रह का है सीढ़ियों की चौड़ाई चार फीट है और अठारह स्टेप हैं'
const sizes = (text: string) => parseHouseDescription(text).spaces.map((s) => `${s.type} ${s.stairs ? `${s.stairs.widthFt}w${s.stairs.steps}` : `${s.lengthFt}x${s.widthFt}`}${s.assumed ? '?' : ''}`)

test('unpunctuated speech gives the same rooms as the brief', () => {
  const r = parseHouseDescription(BRIEF)
  assert.deepEqual([r.houseLengthFt, r.houseWidthFt], [40, 45])
  assert.deepEqual(sizes(BRIEF), ['bedroom 12x12', 'bedroom 12x12', 'bedroom 10x10', 'kitchen 8x10?', 'bathroom 6x8?', 'bathroom 6x8?', 'porch 12x15', 'staircase 4w18?'])
})

test('other ways people say it', () => {
  assert.deepEqual(sizes('किचन आठ बाई दस का और बाथरूम पांच बाई सात का'), ['kitchen 8x10?', 'bathroom 5x7?'])
  assert.deepEqual(sizes('ड्राइंग रूम 14 बाई 16 स्टोर रूम 6 बाई 6'), ['drawing 14x16', 'store 6x6'])
  assert.deepEqual(sizes('दो कमरे बारह बाई दस के हैं'), ['bedroom 12x10', 'bedroom 12x10'])
  assert.deepEqual(sizes('कमरा बारह फीट लंबा दस फीट चौड़ा है'), ['bedroom 12x10'])
  assert.deepEqual(sizes('kitchen 8 by 10 aur 2 bathroom 5 by 7'), ['kitchen 8x10?', 'bathroom 5x7?', 'bathroom 5x7?'])
  assert.deepEqual(sizes('कमरा दस फीट छह इंच बाई बारह फीट'), ['bedroom 10.5x12'])
  const bath = parseHouseDescription('बाथरूम पांच बाई सात का है सात फीट तक टाइल लगानी है').spaces[0]
  assert.equal(bath.wallHeightFt, 7)
  assert.deepEqual(parseHouseDescription('ग्राउंड फ्लोर पर एक कमरा दस बाई दस पहली मंजिल पर एक कमरा बारह बाई बारह').spaces.map((s) => s.floorNo), [0, 1])
  assert.equal(parseHouseDescription('नमस्ते').matched, false)
})

test('boxes are rounded once for the whole house, not once per room', () => {
  const rooms = Array.from({ length: 4 }, (_, i) => ({ ...makeSpace('bedroom', { id: `r${i}`, lengthFt: 10, widthFt: 10 }), floorProductId: 2, skirting: false }))
  const m = computeEstimate(rooms, [tile], cfg).materials[0]
  assert.equal(m.boxes, 25) // 400 / 16, where per-room rounding would buy 28
  assert.equal(m.remainingSqft, 0)
})

test('skirting works for tiles sold by area and by box', () => {
  const room = { ...makeSpace('bedroom', { id: 'r', lengthFt: 12, widthFt: 12 }), floor: false, skirtingProductId: 1 }
  assert.equal(computeEstimate([room], [marble], cfg).materials[0].pricingQty, 16) // 48 ft × 4 in
  assert.equal(computeEstimate([{ ...room, skirtingProductId: 2 }], [tile], cfg).materials[0].boxes, 1)
})

test('walls: openings above the tiled height, exclusions, single walls and backsplash', () => {
  const wall = (patch: object) => computeSpace({ ...makeSpace('bathroom', { id: 'b', lengthFt: 8, widthFt: 6 }), wallHeightFt: 4, ...patch }).wallNetSqft
  assert.equal(wall({}), 112)
  assert.equal(wall({ deductions: [{ kind: 'door', widthFt: 3, heightFt: 7, count: 1 }] }), 100)
  assert.equal(wall({ deductions: [{ kind: 'other', widthFt: 2, heightFt: 2, count: 1 }] }), 108)
  assert.equal(wall({ wallSides: [true, false, false, false] }), 32)
  const kitchen = { ...makeSpace('kitchen', { id: 'k', lengthFt: 8, widthFt: 10 }) }
  const c = computeSpace(kitchen)
  const tiled = c.lines.filter((l) => l.surface === 'wall' || l.surface === 'backsplash').reduce((a, l) => a + l.areaSqft, 0)
  assert.equal(tiled, c.wallGrossSqft)
  assert.equal(computeSpace(makeSpace('exterior', { id: 'e', lengthFt: 30, widthFt: 1 })).wallNetSqft, 300)
})

test('L-shape: one corner cut keeps the perimeter, an added bay extends it', () => {
  const base = makeSpace('living', { id: 'l', lengthFt: 20, widthFt: 15 })
  const l = computeSpace({ ...base, sections: [{ kind: 'cut', lengthFt: 8, widthFt: 5 }] })
  assert.deepEqual([l.floorAreaSqft, l.skirtingRft], [260, 70])
  const bay = computeSpace({ ...base, sections: [{ kind: 'add', lengthFt: 6, widthFt: 3 }] })
  assert.deepEqual([bay.floorAreaSqft, bay.skirtingRft], [318, 76])
  assert.equal(computeSpace({ ...base, sections: [{ kind: 'cut', lengthFt: 99, widthFt: 99 }] }).floorAreaSqft, 0)
})

test('grout depends on tile size and joint', () => {
  // (600+600)/(600×600) × 9 × 3 × 1.6 = 0.144 kg/sq m
  assert.ok(Math.abs(groutKgPerSqftFor(tile, cfg) * 10.7639 - 0.144) < 1e-4)
  assert.ok(groutKgPerSqftFor({ tileWidthMm: 300, tileHeightMm: 300, thicknessMm: 9 }, cfg) > groutKgPerSqftFor(tile, cfg) * 1.9)
})

test('adhesive sold by the kilo is billed in kilos', () => {
  const room = { ...makeSpace('bedroom', { id: 'r', lengthFt: 10, widthFt: 10 }), skirting: false }
  const kg: OptionProduct = { id: 9, name: 'Adhesive', pricingUnit: 'kg', sellingPrice: 10 }
  const e = computeEstimate([room], [kg], { ...cfg, adhesiveProductId: 9 }).extras[0]
  assert.equal(e.quantity, 4)
  assert.deepEqual([e.bill!.quantity, e.amountPaise], [80, 80000])
})

test('budget options use real suitable products only', () => {
  const cheap: OptionProduct = { ...tile, id: 3, name: 'Basic Tile', sellingPrice: 400 }
  const glue: OptionProduct = { id: 4, name: 'Tile Adhesive', categoryName: 'Adhesive', pricingUnit: 'sqft', sellingPrice: 1 }
  const unpriced: OptionProduct = { ...tile, id: 5, name: 'New Tile', sellingPrice: 0 }
  const room = makeSpace('bedroom', { id: 'r', lengthFt: 12, widthFt: 12 })
  const options = buildBudgetOptions([room], [tile, marble, cheap, glue, unpriced], cfg)
  assert.deepEqual(options.map((o) => [o.tier, o.spaces[0].floorProductId]), [['budget', '3'], ['standard', '2'], ['premium', '1']])
  assert.ok(options[0].result.totals.totalCostPaise < options[2].result.totals.totalCostPaise)
  assert.equal(buildBudgetOptions([room], [tile], cfg).length, 1)
})
