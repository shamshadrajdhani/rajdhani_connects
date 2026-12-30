import { multiplyToPaise, roundQuantity } from './money'
import { boxCoverageSqft, SQFT_PER_SQM, tileAreaSqft } from './units'
import type { PackSpec, PricingUnit } from './types'

export type RoomType =
  | 'bedroom'
  | 'living'
  | 'dining'
  | 'kitchen'
  | 'bathroom'
  | 'balcony'
  | 'porch'
  | 'parking'
  | 'staircase'
  | 'terrace'
  | 'store'
  | 'utility'
  | 'corridor'
  | 'toilet'
  | 'drawing'
  | 'garage'
  | 'exterior'
  | 'other'

export interface RoomPreset {
  hi: string
  en: string
  lengthFt: number
  widthFt: number
  wallHeightFt: number
  wallMode: 'none' | 'partial' | 'full'
  /** Height of tiled wall (feet) when wallMode is partial/full. */
  wallTileHeightFt: number
  skirting: boolean
  counter: boolean
  assumedDims: boolean
}

export const ROOM_PRESETS: Record<RoomType, RoomPreset> = {
  bedroom: { hi: 'कमरा', en: 'Bedroom', lengthFt: 12, widthFt: 12, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 10, skirting: true, counter: false, assumedDims: true },
  living: { hi: 'बैठक', en: 'Living room', lengthFt: 12, widthFt: 15, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 10, skirting: true, counter: false, assumedDims: true },
  dining: { hi: 'भोजन कक्ष', en: 'Dining room', lengthFt: 10, widthFt: 12, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 10, skirting: true, counter: false, assumedDims: true },
  kitchen: { hi: 'रसोई', en: 'Kitchen', lengthFt: 8, widthFt: 10, wallHeightFt: 10, wallMode: 'partial', wallTileHeightFt: 2, skirting: true, counter: true, assumedDims: true },
  bathroom: { hi: 'बाथरूम', en: 'Bathroom', lengthFt: 6, widthFt: 8, wallHeightFt: 9, wallMode: 'full', wallTileHeightFt: 7, skirting: false, counter: false, assumedDims: true },
  balcony: { hi: 'बालकनी', en: 'Balcony', lengthFt: 4, widthFt: 10, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: true, counter: false, assumedDims: true },
  porch: { hi: 'पोर्च', en: 'Porch', lengthFt: 10, widthFt: 12, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: true, counter: false, assumedDims: true },
  parking: { hi: 'पार्किंग', en: 'Parking', lengthFt: 10, widthFt: 16, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: false, counter: false, assumedDims: true },
  staircase: { hi: 'सीढ़ी', en: 'Staircase', lengthFt: 4, widthFt: 12, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: false, counter: false, assumedDims: false },
  terrace: { hi: 'छत', en: 'Terrace', lengthFt: 10, widthFt: 12, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: false, counter: false, assumedDims: true },
  store: { hi: 'स्टोर', en: 'Store room', lengthFt: 6, widthFt: 8, wallHeightFt: 9, wallMode: 'none', wallTileHeightFt: 0, skirting: true, counter: false, assumedDims: true },
  utility: { hi: 'यूटिलिटी', en: 'Utility', lengthFt: 5, widthFt: 6, wallHeightFt: 9, wallMode: 'partial', wallTileHeightFt: 4, skirting: true, counter: false, assumedDims: true },
  corridor: { hi: 'गलियारा', en: 'Corridor', lengthFt: 4, widthFt: 10, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: true, counter: false, assumedDims: true },
  toilet: { hi: 'टॉयलेट', en: 'Toilet', lengthFt: 4, widthFt: 5, wallHeightFt: 9, wallMode: 'full', wallTileHeightFt: 7, skirting: false, counter: false, assumedDims: true },
  drawing: { hi: 'ड्राइंग रूम', en: 'Drawing room', lengthFt: 12, widthFt: 14, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 10, skirting: true, counter: false, assumedDims: true },
  garage: { hi: 'गैराज', en: 'Garage', lengthFt: 10, widthFt: 18, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: false, counter: false, assumedDims: true },
  exterior: { hi: 'बाहर की दीवार', en: 'Exterior wall', lengthFt: 20, widthFt: 1, wallHeightFt: 10, wallMode: 'full', wallTileHeightFt: 10, skirting: false, counter: false, assumedDims: true },
  other: { hi: 'अन्य जगह', en: 'Other area', lengthFt: 10, widthFt: 10, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: true, counter: false, assumedDims: true },
}

export type SurfaceKind = 'floor' | 'wall' | 'accent' | 'skirting' | 'counter' | 'backsplash' | 'tread' | 'riser' | 'landing' | 'cladding'

export const SURFACE_LABELS: Record<SurfaceKind, string> = {
  floor: 'फर्श',
  wall: 'दीवार',
  accent: 'डिज़ाइन दीवार',
  skirting: 'स्कर्टिंग',
  counter: 'किचन प्लेटफॉर्म',
  backsplash: 'बैकस्प्लैश',
  tread: 'सीढ़ी ट्रेड',
  riser: 'सीढ़ी राइजर',
  landing: 'लैंडिंग',
  cladding: 'साइड क्लैडिंग',
}

/** A piece added to, or cut out of, the main rectangle. An L-shape is the full rectangle with one corner cut. */
export interface FloorSection {
  kind: 'add' | 'cut'
  /** Side that runs along the room wall. */
  lengthFt: number
  widthFt: number
}

/** A patch of wall finished in a different material (highlighter, shower wall, decorative band). */
export interface AccentArea {
  label: string
  widthFt: number
  heightFt: number
  productId: ProductRef
}

export interface SpaceDeduction {
  kind: 'door' | 'window' | 'other'
  widthFt: number
  heightFt: number
  count: number
}

export interface StairsInput {
  steps: number
  risers: number
  widthFt: number
  treadDepthFt: number
  riserHeightFt: number
  landingCount: number
  landingLengthFt: number
  landingWidthFt: number
  cladding: boolean
  claddingLengthFt: number
  claddingHeightFt: number
  productId: ProductRef
}

export interface SpaceInput {
  id: string
  type: RoomType
  name: string
  lengthFt: number
  widthFt: number
  assumed: boolean
  /** 0 = ground floor. */
  floorNo: number
  /** Overrides the project wastage for this space, e.g. diagonal laying. */
  wastagePct: number | null
  sections: FloorSection[]
  /** Which walls are tiled: the two long walls, then the two short ones. */
  wallSides: [boolean, boolean, boolean, boolean]
  accents: AccentArea[]
  sinkSqft: number
  floor: boolean
  floorProductId: ProductRef
  wallMode: 'none' | 'partial' | 'full'
  wallHeightFt: number
  wallProductId: ProductRef
  skirting: boolean
  skirtingHeightIn: number
  skirtingProductId: ProductRef
  counter: boolean
  counterLengthFt: number
  counterWidthFt: number
  counterProductId: ProductRef
  backsplash: boolean
  backsplashLengthFt: number
  backsplashHeightFt: number
  backsplashProductId: ProductRef
  deductions: SpaceDeduction[]
  stairs: StairsInput | null
}

export function makeSpace(type: RoomType, options: { id: string; name?: string; lengthFt?: number; widthFt?: number; assumed?: boolean }): SpaceInput {
  const preset = ROOM_PRESETS[type]
  const lengthFt = options.lengthFt && options.lengthFt > 0 ? options.lengthFt : preset.lengthFt
  const widthFt = options.widthFt && options.widthFt > 0 ? options.widthFt : preset.widthFt
  const counterLengthFt = type === 'kitchen' ? Math.max(1, Math.round(widthFt)) : 0
  return {
    id: options.id,
    type,
    name: options.name ?? preset.hi,
    lengthFt,
    widthFt,
    assumed: options.assumed ?? (options.lengthFt === undefined || options.widthFt === undefined ? preset.assumedDims : false),
    floorNo: 0,
    wastagePct: null,
    sections: [],
    wallSides: [true, true, true, true],
    accents: [],
    sinkSqft: 0,
    floor: type !== 'staircase' && type !== 'exterior',
    floorProductId: null,
    wallMode: preset.wallMode,
    wallHeightFt: preset.wallMode === 'none' ? 0 : preset.wallTileHeightFt,
    wallProductId: null,
    skirting: preset.skirting,
    skirtingHeightIn: 4,
    skirtingProductId: null,
    counter: preset.counter,
    counterLengthFt,
    counterWidthFt: 2,
    counterProductId: null,
    backsplash: type === 'kitchen',
    backsplashLengthFt: counterLengthFt,
    backsplashHeightFt: 2,
    backsplashProductId: null,
    deductions: [],
    stairs:
      type === 'staircase'
        ? {
            steps: 16,
            risers: 17,
            widthFt: 4,
            treadDepthFt: 1,
            riserHeightFt: 0.67,
            landingCount: 0,
            landingLengthFt: 0,
            landingWidthFt: 0,
            cladding: false,
            claddingLengthFt: 0,
            claddingHeightFt: 0,
            productId: null,
          }
        : null,
  }
}

export interface SpaceLine {
  surface: SurfaceKind
  label: string
  areaSqft: number
  runningFt?: number
  productId: ProductRef
  note?: string
}

export interface SpaceComputation {
  id: string
  name: string
  type: RoomType
  lines: SpaceLine[]
  floorAreaSqft: number
  wallGrossSqft: number
  wallDeductionSqft: number
  wallNetSqft: number
  skirtingRft: number
  skirtingAreaSqft: number
  notes: string[]
}

const safeNumber = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

export function computeSpace(space: SpaceInput): SpaceComputation {
  const L = safeNumber(space.lengthFt)
  const W = safeNumber(space.widthFt)
  const notes: string[] = []
  const lines: SpaceLine[] = []
  const prefix = space.name
  let floorAreaSqft = 0
  let wallGrossSqft = 0
  let wallDeductionSqft = 0
  let wallNetSqft = 0
  let skirtingRft = 0
  let skirtingAreaSqft = 0

  const sections = space.sections ?? []
  const sectionArea = (kind: FloorSection['kind']) => sections.filter((s) => s.kind === kind).reduce((sum, s) => sum + safeNumber(s.lengthFt) * safeNumber(s.widthFt), 0)
  // Cutting a corner leaves the perimeter unchanged; an added bay adds its two side walls.
  const perimeterFt = 2 * (L + W) + sections.filter((s) => s.kind === 'add').reduce((sum, s) => sum + 2 * safeNumber(s.widthFt), 0)
  const cutTooBig = sectionArea('cut') >= L * W + sectionArea('add') && sectionArea('cut') > 0
  if (cutTooBig) notes.push('काटा गया हिस्सा कमरे से बड़ी है — नाप जांचें')

  if (space.floor && L > 0 && W > 0) {
    floorAreaSqft = Math.max(0, L * W + sectionArea('add') - sectionArea('cut'))
    if (floorAreaSqft > 0) lines.push({ surface: 'floor', label: `${prefix} — फर्श`, areaSqft: floorAreaSqft, productId: space.floorProductId })
  }

  if (space.wallMode !== 'none' && space.wallHeightFt > 0 && L > 0 && W > 0) {
    const height = Math.min(space.wallHeightFt, 50)
    const sides = space.wallSides ?? [true, true, true, true]
    const allSides = sides.every(Boolean)
    const runFt = space.type === 'exterior' ? L : allSides ? perimeterFt : (Number(sides[0]) + Number(sides[1])) * L + (Number(sides[2]) + Number(sides[3])) * W
    wallGrossSqft = runFt * height
    // Only the part of an opening that lies inside the tiled height saves any tile.
    wallDeductionSqft = space.deductions.reduce((sum, d) => sum + safeNumber(d.widthFt) * Math.min(safeNumber(d.heightFt), height) * Math.max(0, Math.floor(safeNumber(d.count))), 0)
    // Surfaces finished in another material are measured separately, never twice.
    const accentSqft = (space.accents ?? []).reduce((sum, a) => sum + safeNumber(a.widthFt) * safeNumber(a.heightFt), 0)
    const backsplashSqft = space.backsplash ? safeNumber(space.backsplashLengthFt) * safeNumber(space.backsplashHeightFt) : 0
    if (wallDeductionSqft > wallGrossSqft) {
      notes.push('दरवाज़े-खिड़की की पक्की नाप दीवार से बड़ी है — दीवार का क्षेत्रफल 0 रखा गया है')
    }
    if (backsplashSqft > 0) notes.push('प्लेटफॉर्म के ऊपर की टाइल दीवार से अलग गिनी गई है')
    wallNetSqft = Math.max(0, wallGrossSqft - wallDeductionSqft - accentSqft - backsplashSqft)
    if (wallNetSqft > 0) {
      lines.push({
        surface: 'wall',
        label: `${prefix} — दीवार`,
        areaSqft: wallNetSqft,
        productId: space.wallProductId,
        note: wallNetSqft < wallGrossSqft && wallDeductionSqft > 0 ? `कुल ${roundQuantity(wallGrossSqft, 2)} − दरवाज़े/खिड़की ${roundQuantity(wallDeductionSqft, 2)} वर्ग फुट` : undefined,
      })
    }
  }

  for (const accent of space.accents ?? []) {
    const area = safeNumber(accent.widthFt) * safeNumber(accent.heightFt)
    if (area > 0) lines.push({ surface: 'accent', label: `${prefix} — ${accent.label || SURFACE_LABELS.accent}`, areaSqft: area, productId: accent.productId })
  }

  if (space.skirting && L > 0 && W > 0) {
    const doorWidths = space.deductions
      .filter((d) => d.kind === 'door')
      .reduce((sum, d) => sum + safeNumber(d.widthFt) * Math.max(0, Math.floor(safeNumber(d.count))), 0)
    skirtingRft = Math.max(0, perimeterFt - doorWidths)
    const heightFt = safeNumber(space.skirtingHeightIn) / 12
    skirtingAreaSqft = skirtingRft * heightFt
    if (skirtingRft > 0) {
      lines.push({
        surface: 'skirting',
        label: `${prefix} — स्कर्टिंग`,
        areaSqft: skirtingAreaSqft,
        runningFt: skirtingRft,
        productId: space.skirtingProductId,
        note: `${roundQuantity(skirtingRft, 2)} रनिंग फुट × ${space.skirtingHeightIn} इंच`,
      })
    }
  }

  if (space.counter && space.counterLengthFt > 0 && space.counterWidthFt > 0) {
    const area = Math.max(0, space.counterLengthFt * space.counterWidthFt - safeNumber(space.sinkSqft))
    if (area > 0) lines.push({ surface: 'counter', label: `${prefix} — प्लेटफॉर्म`, areaSqft: area, runningFt: space.counterLengthFt, productId: space.counterProductId })
  }

  if (space.backsplash && space.backsplashLengthFt > 0 && space.backsplashHeightFt > 0) {
    const area = space.backsplashLengthFt * space.backsplashHeightFt
    lines.push({ surface: 'backsplash', label: `${prefix} — बैकस्प्लैश`, areaSqft: area, productId: space.backsplashProductId })
  }

  if (space.type === 'staircase' && space.stairs) {
    const s = space.stairs
    const width = safeNumber(s.widthFt)
    const treads = Math.max(0, Math.floor(safeNumber(s.steps)))
    const risers = Math.max(0, Math.floor(safeNumber(s.risers)))
    const treadArea = treads * width * safeNumber(s.treadDepthFt)
    const riserArea = risers * width * safeNumber(s.riserHeightFt)
    const landingArea = Math.max(0, Math.floor(safeNumber(s.landingCount))) * safeNumber(s.landingLengthFt) * safeNumber(s.landingWidthFt)
    if (treadArea > 0) lines.push({ surface: 'tread', label: `${prefix} — ट्रेड (${treads} स्टेप)`, areaSqft: treadArea, runningFt: treads * width, productId: s.productId })
    if (riserArea > 0) lines.push({ surface: 'riser', label: `${prefix} — राइजर (${risers} नग)`, areaSqft: riserArea, runningFt: risers * width, productId: s.productId })
    if (landingArea > 0) lines.push({ surface: 'landing', label: `${prefix} — लैंडिंग`, areaSqft: landingArea, productId: s.productId })
    if (s.cladding && s.claddingLengthFt > 0 && s.claddingHeightFt > 0) {
      lines.push({ surface: 'cladding', label: `${prefix} — साइड क्लैडिंग`, areaSqft: s.claddingLengthFt * s.claddingHeightFt, productId: s.productId })
    }
    notes.push('ट्रेड और राइजर की गिनती साइट पर जांच लें')
  }

  if (space.assumed) notes.push('नाप अनुमानित है — साइट पर नाप लेकर ठीक करें')

  return { id: space.id, name: space.name, type: space.type, lines, floorAreaSqft, wallGrossSqft, wallDeductionSqft, wallNetSqft, skirtingRft, skirtingAreaSqft, notes }
}

export interface EstimatorProduct extends PackSpec {
  id: number
  thicknessMm?: number | null
  /** Set when this sellable item is a variant of the product. */
  variantId?: number | null
  name: string
  sellingPrice: number
}

/** A product is referenced by its id; a variant by "productId:variantId". */
export type ProductRef = string | number | null

export const sellableKey = (p: { id: number; variantId?: number | null }) => (p.variantId ? `${p.id}:${p.variantId}` : String(p.id))
const refKey = (ref: ProductRef) => (ref == null ? null : String(ref))

export interface EstimateConfig {
  wastagePct: number
  adhesiveBagCoverageSqft: number
  adhesiveBedMm: number
  adhesiveBagKg: number
  adhesiveProductId: number | null
  /** Used only when the tile's size is not known; otherwise grout follows tile size and joint width. */
  groutKgPerSqft: number
  groutJointMm: number
  groutDensity: number
  groutPackKg: number
  groutProductId: number | null
}

export const DEFAULT_ESTIMATE_CONFIG: EstimateConfig = {
  wastagePct: 8,
  adhesiveBagCoverageSqft: 32.29, // ≈ 3 sq m per 20 kg bag at a 3 mm bed
  adhesiveBedMm: 3,
  adhesiveBagKg: 20,
  adhesiveProductId: null,
  groutKgPerSqft: 0.035,
  groutJointMm: 3,
  groutDensity: 1.6,
  groutPackKg: 1,
  groutProductId: null,
}

export interface RequirementResult {
  ok: boolean
  reason?: string
  netQty: number
  qtyWithWastage: number
  pricingQty: number
  pricingUnit: PricingUnit
  pieces: number | null
  boxes: number | null
  coverageSqft: number | null
  amountPaise: number
}

const ceilTo = (value: number, decimals = 3) => {
  const f = 10 ** decimals
  return Math.ceil(Number((value * f).toPrecision(12))) / f
}

/** Turns a required area / running length into purchasable quantity, pieces, boxes and cost. */
export function requirementFor(
  need: { areaSqft?: number; runningFt?: number },
  product: EstimatorProduct,
  wastagePct: number,
): RequirementResult {
  const wastage = Math.max(0, Math.min(50, wastagePct))
  const unit = product.pricingUnit
  const fail = (reason: string): RequirementResult => ({ ok: false, reason, netQty: 0, qtyWithWastage: 0, pricingQty: 0, pricingUnit: unit, pieces: null, boxes: null, coverageSqft: null, amountPaise: 0 })

  if (unit === 'rft' || unit === 'rm') {
    if (need.runningFt == null) return fail('इस प्रोडक्ट के लिए रनिंग फीट की नाप चाहिए')
    const withW = need.runningFt * (1 + wastage / 100)
    const pricingQty = unit === 'rft' ? withW : withW / 3.2808398950131
    const rounded = ceilTo(pricingQty, 2)
    return { ok: true, netQty: need.runningFt, qtyWithWastage: withW, pricingQty: rounded, pricingUnit: unit, pieces: null, boxes: null, coverageSqft: null, amountPaise: multiplyToPaise(rounded, product.sellingPrice) }
  }

  if (need.areaSqft == null || need.areaSqft <= 0) return fail('क्षेत्रफल नहीं है')
  const net = need.areaSqft
  const withW = net * (1 + wastage / 100)
  const tileArea = tileAreaSqft(product.tileWidthMm, product.tileHeightMm, product.sizeWidthFt, product.sizeHeightFt)
  const boxArea = boxCoverageSqft(product)

  if ((unit === 'sqft' || unit === 'sqm') && product.piecesPerBox && boxArea && boxArea > 0) {
    // Priced by area but packed in boxes: the customer can only buy whole boxes.
    const boxes = Math.ceil(withW / boxArea - 1e-9)
    const coverage = boxes * boxArea
    const pricingQty = roundQuantity(unit === 'sqft' ? coverage : coverage / SQFT_PER_SQM)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty, pricingUnit: unit, pieces: boxes * product.piecesPerBox, boxes, coverageSqft: coverage, amountPaise: product.areaRateSqft!=null?multiplyToPaise(unit==='sqft'?pricingQty:pricingQty*SQFT_PER_SQM,product.areaRateSqft):multiplyToPaise(pricingQty, product.sellingPrice) }
  }
  if (unit === 'sqft') {
    const pricingQty = ceilTo(withW, 2)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty, pricingUnit: unit, pieces: null, boxes: null, coverageSqft: withW, amountPaise: product.areaRateSqft!=null?multiplyToPaise(unit==='sqft'?pricingQty:pricingQty*SQFT_PER_SQM,product.areaRateSqft):multiplyToPaise(pricingQty, product.sellingPrice) }
  }
  if (unit === 'sqm') {
    const pricingQty = ceilTo(withW / SQFT_PER_SQM, 2)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty, pricingUnit: unit, pieces: null, boxes: null, coverageSqft: withW, amountPaise: product.areaRateSqft!=null?multiplyToPaise(unit==='sqft'?pricingQty:pricingQty*SQFT_PER_SQM,product.areaRateSqft):multiplyToPaise(pricingQty, product.sellingPrice) }
  }
  if (unit === 'box') {
    if (!boxArea || boxArea <= 0) return fail('बॉक्स में कितना आता है, यह प्रोडक्ट में भरें')
    const boxes = Math.ceil(withW / boxArea - 1e-9)
    const pieces = product.piecesPerBox ? boxes * product.piecesPerBox : tileArea ? Math.ceil(withW / tileArea - 1e-9) : null
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty: boxes, pricingUnit: unit, pieces, boxes, coverageSqft: boxes * boxArea, amountPaise: product.areaRateSqft!=null?multiplyToPaise(boxes*boxArea,product.areaRateSqft):multiplyToPaise(boxes, product.sellingPrice) }
  }
  if (unit === 'piece' || unit === 'slab') {
    if (!tileArea || tileArea <= 0) return fail('टाइल/स्लैब की नाप प्रोडक्ट में भरें')
    const pieces = Math.ceil(withW / tileArea - 1e-9)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty: pieces, pricingUnit: unit, pieces, boxes: null, coverageSqft: pieces * tileArea, amountPaise: product.areaRateSqft!=null?multiplyToPaise(pieces*tileArea,product.areaRateSqft):multiplyToPaise(pieces, product.sellingPrice) }
  }
  return fail('यह प्रोडक्ट क्षेत्रफल से नहीं गिना जा सकता')
}

export interface MaterialGroup {
  productId: number
  variantId: number | null
  productName: string
  pricingUnit: PricingUnit
  rate: number
  netSqft: number
  runningFt: number
  qtyWithWastageSqft: number
  pricingQty: number
  pieces: number | null
  boxes: number | null
  coverageSqft: number | null
  /** Bought coverage minus the area it will finish: offcuts and spare tiles. */
  remainingSqft: number | null
  amountPaise: number
  surfaces: string[]
}

export interface UnassignedArea {
  surface: SurfaceKind
  label: string
  areaSqft: number
  runningFt?: number
}

export interface ExtraRequirement {
  key: 'adhesive' | 'grout'
  label: string
  quantity: number
  unit: string
  amountPaise: number
  note: string
  /** What goes on the bill, in the chosen product's own unit; null until a product is chosen. */
  bill: { productId: number; variantId: number | null; quantity: number; unit: PricingUnit } | null
}

export interface EstimateResult {
  spaces: SpaceComputation[]
  materials: MaterialGroup[]
  unassigned: UnassignedArea[]
  extras: ExtraRequirement[]
  totals: {
    floorAreaSqft: number
    wallAreaSqft: number
    skirtingRft: number
    counterAreaSqft: number
    backsplashAreaSqft: number
    staircaseAreaSqft: number
    tilingAreaSqft: number
    materialCostPaise: number
    extrasCostPaise: number
    totalCostPaise: number
  }
  warnings: string[]
}

/** Grout in kg per square foot from the joint volume: (L + W) / (L × W) × thickness × joint × density. */
export function groutKgPerSqftFor(product: { tileWidthMm?: number | null; tileHeightMm?: number | null; thicknessMm?: number | null } | undefined, config: EstimateConfig): number {
  const l = product?.tileWidthMm ?? 0
  const w = product?.tileHeightMm ?? 0
  if (l <= 0 || w <= 0 || config.groutJointMm <= 0) return config.groutKgPerSqft
  const kgPerSqm = ((l + w) / (l * w)) * (product?.thicknessMm || 9) * config.groutJointMm * config.groutDensity
  return kgPerSqm / SQFT_PER_SQM
}

const STAIR_SURFACES: SurfaceKind[] = ['tread', 'riser', 'landing', 'cladding']

export function computeEstimate(spaces: SpaceInput[], products: EstimatorProduct[], config: EstimateConfig = DEFAULT_ESTIMATE_CONFIG): EstimateResult {
  const computations = spaces.map(computeSpace)
  const productMap = new Map(products.map((p) => [sellableKey(p), p]))
  // Areas are added up per product first and rounded once, so ten rooms do not each buy a spare box.
  const needs = new Map<string, { product: EstimatorProduct; net: number; withWastage: number; runningNet: number; running: number; surfaces: string[] }>()
  const unassigned: UnassignedArea[] = []
  const warnings: string[] = []
  const totals = { floorAreaSqft: 0, wallAreaSqft: 0, skirtingRft: 0, counterAreaSqft: 0, backsplashAreaSqft: 0, staircaseAreaSqft: 0, tilingAreaSqft: 0, materialCostPaise: 0, extrasCostPaise: 0, totalCostPaise: 0 }
  let groutKg = 0

  computations.forEach((comp, index) => {
    const wastage = spaces[index].wastagePct ?? config.wastagePct
    if (comp.notes.some((n) => n.includes('बड़ी है'))) warnings.push(`${comp.name}: नाप आपस में मेल नहीं खाती — दरवाज़े, खिड़की या कटे हिस्से की नाप जांचें`)
    for (const line of comp.lines) {
      if (line.surface === 'floor') totals.floorAreaSqft += line.areaSqft
      else if (line.surface === 'wall' || line.surface === 'accent') totals.wallAreaSqft += line.areaSqft
      else if (line.surface === 'skirting') totals.skirtingRft += line.runningFt ?? 0
      else if (line.surface === 'counter') totals.counterAreaSqft += line.areaSqft
      else if (line.surface === 'backsplash') totals.backsplashAreaSqft += line.areaSqft
      else if (STAIR_SURFACES.includes(line.surface)) totals.staircaseAreaSqft += line.areaSqft

      const productKey = refKey(line.productId)
      const product = productKey == null ? undefined : productMap.get(productKey)
      // Kitchen platforms are laid as slabs without tile adhesive or joints.
      if (line.surface !== 'counter') groutKg += line.areaSqft * groutKgPerSqftFor(product, config)
      const leaveOpen = () => unassigned.push({ surface: line.surface, label: line.label, areaSqft: line.areaSqft, runningFt: line.runningFt })
      if (productKey == null) {
        leaveOpen()
        continue
      }
      if (!product) {
        warnings.push(`${line.label}: चुना गया प्रोडक्ट अब उपलब्ध नहीं है`)
        leaveOpen()
        continue
      }
      const check = requirementFor({ areaSqft: line.areaSqft, runningFt: line.runningFt }, product, wastage)
      if (!check.ok) {
        warnings.push(`${line.label} (${product.name}): ${check.reason}`)
        leaveOpen()
        continue
      }
      const need = needs.get(productKey) ?? { product, net: 0, withWastage: 0, runningNet: 0, running: 0, surfaces: [] }
      const factor = 1 + Math.max(0, Math.min(50, wastage)) / 100
      need.net += line.areaSqft
      need.withWastage += line.areaSqft * factor
      need.runningNet += line.runningFt ?? 0
      need.running += (line.runningFt ?? 0) * factor
      need.surfaces.push(line.label)
      needs.set(productKey, need)
    }
  })

  const materials: MaterialGroup[] = [...needs.values()].map((need) => {
    const { product } = need
    const req = requirementFor({ areaSqft: need.withWastage, runningFt: need.running }, product, 0)
    const byLength = product.pricingUnit === 'rft' || product.pricingUnit === 'rm'
    return {
      productId: product.id,
      variantId: product.variantId ?? null,
      productName: product.name,
      pricingUnit: product.pricingUnit,
      rate: product.sellingPrice,
      netSqft: need.net,
      runningFt: need.runningNet,
      qtyWithWastageSqft: need.withWastage,
      pricingQty: req.pricingQty,
      pieces: req.pieces,
      boxes: req.boxes,
      coverageSqft: req.coverageSqft,
      remainingSqft: byLength || req.coverageSqft == null ? null : Math.max(0, req.coverageSqft - need.net),
      amountPaise: req.amountPaise,
      surfaces: need.surfaces,
    }
  })
  totals.materialCostPaise = materials.reduce((sum, m) => sum + m.amountPaise, 0)

  const skirtingSqft = computations.reduce((sum, c) => sum + c.skirtingAreaSqft, 0)
  totals.tilingAreaSqft = totals.floorAreaSqft + totals.wallAreaSqft + totals.backsplashAreaSqft + totals.staircaseAreaSqft + skirtingSqft

  const extras: ExtraRequirement[] = []
  if (totals.tilingAreaSqft > 0) {
    const bedFactor = config.adhesiveBedMm > 0 ? config.adhesiveBedMm / 3 : 1
    const bags = config.adhesiveBagCoverageSqft > 0 ? Math.ceil((totals.tilingAreaSqft * bedFactor) / config.adhesiveBagCoverageSqft - 1e-9) : 0
    const packs = config.groutPackKg > 0 ? Math.ceil(groutKg / config.groutPackKg - 1e-9) : 0
    const addExtra = (key: ExtraRequirement['key'], label: string, quantity: number, packKg: number, unit: string, productId: number | null, note: string) => {
      const product = productId != null ? productMap.get(String(productId)) : undefined
      const billQty = product?.pricingUnit === 'kg' ? quantity * packKg : quantity
      if (quantity > 0 && !product) warnings.push(`${label} का प्रोडक्ट नहीं चुना — इसकी रकम कुल में नहीं जुड़ी`)
      extras.push({
        key,
        label,
        quantity,
        unit,
        note,
        amountPaise: product ? multiplyToPaise(billQty, product.sellingPrice) : 0,
        bill: product && billQty > 0 ? { productId: product.id, variantId: product.variantId ?? null, quantity: billQty, unit: product.pricingUnit } : null,
      })
    }
    addExtra('adhesive', 'टाइल एडहेसिव', bags, config.adhesiveBagKg, 'बैग', config.adhesiveProductId, `${config.adhesiveBagKg} किलो बैग, ${config.adhesiveBedMm} मिमी बेड, 3 मिमी पर 1 बैग ≈ ${config.adhesiveBagCoverageSqft} वर्ग फुट`)
    addExtra('grout', 'ग्राउट', packs, config.groutPackKg, `पैक (${config.groutPackKg} किलो)`, config.groutProductId, `लगभग ${roundQuantity(groutKg, 1)} किलो — टाइल की नाप और ${config.groutJointMm} मिमी जोड़ के हिसाब से`)
  }
  totals.extrasCostPaise = extras.reduce((sum, e) => sum + e.amountPaise, 0)
  totals.totalCostPaise = totals.materialCostPaise + totals.extrasCostPaise

  warnings.push('यह अनुमानित सामग्री गणना है — कटिंग लेआउट और नाप साइट पर जांचकर पक्का करें')

  return { spaces: computations, materials, unassigned, extras, totals, warnings }
}

// ---------------------------------------------------------------------------
// Budget / Standard / Premium
// ---------------------------------------------------------------------------

export type BudgetTier = 'budget' | 'standard' | 'premium'
export interface OptionProduct extends EstimatorProduct {
  categoryName?: string | null
  categorySlug?: string | null
  subcategory?: string | null
  material?: string | null
}

const STONE = /marble|granite|stone|kota|quartz|मार्बल|ग्रेनाइट|पत्थर|कोटा/i
const TILE = /tile|vitrified|ceramic|टाइल/i
const NOT_SURFACE = /adhesive|grout|glue|epoxy|spacer|sanitary|basin|faucet|mixer|chemical|cleaner|एडहेसिव|ग्राउट|केमिकल/i
const WALL_ONLY = /wall tile|elevation|highlighter|दीवार/i
const FLOOR_ONLY = /floor tile|parking|paver|फर्श|पार्किंग/i
const OUTDOOR = /parking|outdoor|paver|heavy|kota|stone|पार्किंग|कोटा/i

type SurfaceUse = 'floor' | 'outdoor' | 'wall' | 'slab'
function suits(product: OptionProduct, use: SurfaceUse): boolean {
  const text = [product.categorySlug, product.categoryName, product.subcategory, product.material, product.name].filter(Boolean).join(' ')
  if (NOT_SURFACE.test(text)) return false
  if (use === 'slab') return STONE.test(text) && !TILE.test(text)
  if (!STONE.test(text) && !TILE.test(text)) return false
  if (use === 'wall') return !FLOOR_ONLY.test(text)
  if (use === 'outdoor') return OUTDOOR.test(text) && !WALL_ONLY.test(text)
  return !WALL_ONLY.test(text)
}

/** Real cost of finishing one square foot; null when the product cannot be priced by area. */
export function ratePerSqft(product: EstimatorProduct): number | null {
  if (product.areaRateSqft != null) return product.areaRateSqft > 0 ? product.areaRateSqft : null
  if (product.sellingPrice <= 0) return null
  const area = product.pricingUnit === 'sqft' ? 1 : product.pricingUnit === 'sqm' ? SQFT_PER_SQM : product.pricingUnit === 'box' ? boxCoverageSqft(product) : product.pricingUnit === 'piece' || product.pricingUnit === 'slab' ? tileAreaSqft(product.tileWidthMm, product.tileHeightMm, product.sizeWidthFt, product.sizeHeightFt) : null
  return area && area > 0 ? product.sellingPrice / area : null
}

export interface BudgetOption {
  tier: BudgetTier
  spaces: SpaceInput[]
  result: EstimateResult
}

/**
 * Fills every surface from the shop's own priced catalogue: the lowest, middle and highest rate that
 * suits each surface. A tier is left out when the catalogue has nothing different to offer for it.
 */
export function buildBudgetOptions(spaces: SpaceInput[], products: OptionProduct[], config: EstimateConfig): BudgetOption[] {
  const pick = (use: SurfaceUse, tier: BudgetTier): ProductRef => {
    let list = products.filter((p) => suits(p, use) && ratePerSqft(p) != null)
    if (list.length === 0 && use === 'outdoor') list = products.filter((p) => suits(p, 'floor') && ratePerSqft(p) != null)
    if (list.length === 0) return null
    list.sort((a, b) => ratePerSqft(a)! - ratePerSqft(b)!)
    return sellableKey(list[tier === 'budget' ? 0 : tier === 'premium' ? list.length - 1 : Math.floor((list.length - 1) / 2)])
  }
  const out: BudgetOption[] = []
  for (const tier of ['budget', 'standard', 'premium'] as const) {
    const floor = pick('floor', tier)
    const outdoor = pick('outdoor', tier)
    const wall = pick('wall', tier)
    const slab = pick('slab', tier)
    const filled = spaces.map((s): SpaceInput => {
      const ground = ['parking', 'porch', 'terrace', 'garage'].includes(s.type) ? outdoor : floor
      return {
        ...s,
        floorProductId: ground,
        wallProductId: wall,
        skirtingProductId: ground,
        counterProductId: slab,
        backsplashProductId: wall,
        accents: (s.accents ?? []).map((a) => ({ ...a, productId: wall })),
        stairs: s.stairs ? { ...s.stairs, productId: slab ?? floor } : null,
      }
    })
    const result = computeEstimate(filled, products, config)
    if (result.materials.length === 0) continue
    if (out.some((o) => o.result.totals.totalCostPaise === result.totals.totalCostPaise)) continue
    out.push({ tier, spaces: filled, result })
  }
  return out
}
