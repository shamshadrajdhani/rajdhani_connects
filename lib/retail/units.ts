import { multiplyToPaise } from './money'
import { UNIT_LABELS, type PackSpec, type PricingUnit } from './types'

export const SQFT_PER_SQM = 10.7639104167
export const RFT_PER_RM = 3.2808398950131
export const MM_PER_FT = 304.8
const MAX_QTY = 10_000_000

export type ConversionResult = { ok: true; qty: number } | { ok: false; reason: string }

export function tileAreaSqft(widthMm?: number | null, heightMm?: number | null, widthFt?: number | null, heightFt?: number | null): number | null {
  if (widthFt && heightFt && widthFt > 0 && heightFt > 0) return widthFt * heightFt
  if (!widthMm || !heightMm || widthMm <= 0 || heightMm <= 0) return null
  return (widthMm / MM_PER_FT) * (heightMm / MM_PER_FT)
}

/** Floor area covered by one box, in square feet: the saved coverage, else pieces × tile area. */
export function boxCoverageSqft(spec: PackSpec): number | null {
  if (spec.sizeWidthFt && spec.sizeHeightFt && spec.piecesPerBox) return spec.sizeWidthFt * spec.sizeHeightFt * spec.piecesPerBox
  if (spec.coveragePerBoxSqft && spec.coveragePerBoxSqft > 0) return spec.coveragePerBoxSqft
  const area = tileAreaSqft(spec.tileWidthMm, spec.tileHeightMm, spec.sizeWidthFt, spec.sizeHeightFt)
  if (area && spec.piecesPerBox && spec.piecesPerBox > 0) return area * spec.piecesPerBox
  return null
}

type ConversionFailure = { ok: false; reason: string }
const ok = (qty: number): ConversionResult => ({ ok: true, qty })
const fail = (reason: string): ConversionFailure => ({ ok: false, reason })

/**
 * Converts a quantity between compatible units for one product. Area units, pieces and boxes are
 * bridged through square feet using the product's tile size / pieces per box. Incompatible units
 * (for example kg → sq ft) are refused instead of guessed.
 */
export function convertQuantity(qty: number, from: PricingUnit, to: PricingUnit, spec: PackSpec): ConversionResult {
  if (!Number.isFinite(qty) || qty <= 0) return fail('मात्रा ठीक नहीं है')
  if (qty > MAX_QTY) return fail('मात्रा बहुत बड़ी है')
  if (from === to) return ok(qty)

  const tileArea = tileAreaSqft(spec.tileWidthMm, spec.tileHeightMm, spec.sizeWidthFt, spec.sizeHeightFt)
  const boxArea = boxCoverageSqft(spec)

  if ((from === 'rft' || from === 'rm') && (to === 'rft' || to === 'rm')) {
    return ok(from === 'rm' ? qty * RFT_PER_RM : qty / RFT_PER_RM)
  }
  if ((from === 'piece' || from === 'slab') && to === 'box') {
    if (spec.piecesPerBox && spec.piecesPerBox > 0) return ok(qty / spec.piecesPerBox)
    if (tileArea && boxArea) return ok((qty * tileArea) / boxArea)
    return fail('पैकिंग जानकारी नहीं है')
  }
  if (from === 'box' && (to === 'piece' || to === 'slab')) {
    if (spec.piecesPerBox && spec.piecesPerBox > 0) return ok(qty * spec.piecesPerBox)
    if (tileArea && boxArea) return ok((qty * boxArea) / tileArea)
    return fail('पैकिंग जानकारी नहीं है')
  }

  const toSqft = (unit: PricingUnit, q: number): number | null => {
    if (unit === 'sqft') return q
    if (unit === 'sqm') return q * SQFT_PER_SQM
    if (unit === 'piece' || unit === 'slab') return tileArea ? q * tileArea : null
    if (unit === 'box') return boxArea ? q * boxArea : null
    return null
  }
  const fromSqft = (unit: PricingUnit, area: number): number | null => {
    if (unit === 'sqft') return area
    if (unit === 'sqm') return area / SQFT_PER_SQM
    if (unit === 'piece' || unit === 'slab') return tileArea ? area / tileArea : null
    if (unit === 'box') return boxArea ? area / boxArea : null
    return null
  }

  const sqft = toSqft(from, qty)
  if (sqft != null) {
    const converted = fromSqft(to, sqft)
    if (converted != null) return ok(converted)
  }
  return fail(`${UNIT_LABELS[from].hi} को ${UNIT_LABELS[to].hi} में बदलने के लिए नाप नहीं है`)
}

/** Units an admin can type for this product (its own unit always comes first). */
export function billingUnitsFor(spec: PackSpec): PricingUnit[] {
  const units: PricingUnit[] = [spec.pricingUnit]
  const add = (u: PricingUnit) => {
    if (!units.includes(u)) units.push(u)
  }
  const tileArea = tileAreaSqft(spec.tileWidthMm, spec.tileHeightMm, spec.sizeWidthFt, spec.sizeHeightFt)
  const boxArea = boxCoverageSqft(spec)
  if (spec.pricingUnit === 'sqft' || spec.pricingUnit === 'sqm' || tileArea || boxArea) {
    add('sqft')
    add('sqm')
  }
  if (spec.piecesPerBox || tileArea) {
    add('piece')
    add('box')
  }
  if (spec.pricingUnit === 'rft' || spec.pricingUnit === 'rm') {
    add('rft')
    add('rm')
  }
  if (spec.pricingUnit === 'slab') add('slab')
  return units
}

export function isAreaMaterial(...values: unknown[]): boolean {
  const label = values.filter(Boolean).join(' ')
  return !/epoxy|adhesive|grout|cement|एपॉक्सी|एपोक्सी|गोंद|ग्राउट|सीमेंट/i.test(label) && /tile|marble|stone|granite|quartz|टाइल|मार्बल|पत्थर|ग्रेनाइट|संगमरमर/i.test(label)
}
export function areaRateFor(spec: PackSpec, rate: number): number | null {
  if (spec.areaRateSqft != null) return spec.areaRateSqft
  if (!spec.areaBilling && spec.pricingUnit !== 'sqft' && spec.pricingUnit !== 'sqm') return null
  const converted = convertQuantity(1, spec.pricingUnit, 'sqft', spec)
  return converted.ok ? rate / converted.qty : null
}
export function feetFromMm(mm?: number | null): number | '' {
  return mm ? Number((mm / MM_PER_FT).toFixed(4)) : ''
}
export interface LineComputation {
  billQty: number
  billUnit: PricingUnit
  pricingQty: number
  pricingUnit: PricingUnit
  rate: number
  amountPaise: number
  areaRate: number | null
  pieces: number | null
  coverageSqft: number | null
}

export type LineResult = ({ ok: true } & LineComputation) | { ok: false; reason: string }

/**
 * Prices one invoice line. `rate` is always the product's saved rate per `spec.pricingUnit` and
 * comes from the server; the admin only chooses quantity and billing unit.
 */
export function computeLine(spec: PackSpec, rate: number, qty: number, billUnit: PricingUnit): LineResult {
  if (!Number.isFinite(rate) || rate < 0) return fail('इस प्रोडक्ट का भाव नहीं लगा है')
  const converted = convertQuantity(qty, billUnit, spec.pricingUnit, spec)
  if (!converted.ok) return { ok: false, reason: converted.reason }
  const pricingQty = converted.qty
  const piecesConv = convertQuantity(qty, billUnit, 'piece', spec)
  const sqftConv = convertQuantity(qty, billUnit, 'sqft', spec)
  const areaRate = areaRateFor(spec, rate)
  if ((spec.areaBilling || spec.areaRateSqft != null) && (!sqftConv.ok || areaRate == null)) return fail('वर्ग फुट निकालने के लिए सही नाप और पैकिंग भरें')
  return {
    ok: true,
    billQty: qty,
    billUnit,
    pricingQty,
    pricingUnit: spec.pricingUnit,
    rate,
    amountPaise: spec.areaRateSqft != null && sqftConv.ok ? multiplyToPaise(sqftConv.qty, spec.areaRateSqft) : multiplyToPaise(pricingQty, rate),
    areaRate,
    pieces: piecesConv.ok ? piecesConv.qty : null,
    coverageSqft: sqftConv.ok ? sqftConv.qty : null,
  }
}
