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
  other: { hi: 'अन्य जगह', en: 'Other area', lengthFt: 10, widthFt: 10, wallHeightFt: 10, wallMode: 'none', wallTileHeightFt: 0, skirting: true, counter: false, assumedDims: true },
}

export type SurfaceKind = 'floor' | 'wall' | 'skirting' | 'counter' | 'backsplash' | 'tread' | 'riser' | 'landing' | 'cladding'

export const SURFACE_LABELS: Record<SurfaceKind, string> = {
  floor: 'फर्श',
  wall: 'दीवार',
  skirting: 'स्कर्टिंग',
  counter: 'किचन प्लेटफॉर्म',
  backsplash: 'बैकस्प्लैश',
  tread: 'सीढ़ी ट्रेड',
  riser: 'सीढ़ी राइजर',
  landing: 'लैंडिंग',
  cladding: 'साइड क्लैडिंग',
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
    floor: type !== 'staircase',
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

  if (space.floor && L > 0 && W > 0) {
    floorAreaSqft = L * W
    lines.push({ surface: 'floor', label: `${prefix} — फर्श`, areaSqft: floorAreaSqft, productId: space.floorProductId })
  }

  if (space.wallMode !== 'none' && space.wallHeightFt > 0 && L > 0 && W > 0) {
    const height = Math.min(space.wallHeightFt, 50)
    wallGrossSqft = 2 * (L + W) * height
    const allowed = space.deductions.filter((d) => d.kind !== 'other')
    wallDeductionSqft = allowed.reduce((sum, d) => sum + safeNumber(d.widthFt) * safeNumber(d.heightFt) * Math.max(0, Math.floor(safeNumber(d.count))), 0)
    if (wallDeductionSqft > wallGrossSqft) {
      notes.push('दरवाज़े-खिड़की की पक्की नाप दीवार से बड़ी है — दीवार का क्षेत्रफल 0 रखा गया है')
    }
    wallNetSqft = Math.max(0, wallGrossSqft - wallDeductionSqft)
    if (wallNetSqft > 0) {
      lines.push({
        surface: 'wall',
        label: `${prefix} — दीवार`,
        areaSqft: wallNetSqft,
        productId: space.wallProductId,
        note: wallDeductionSqft > 0 ? `कुल ${roundQuantity(wallGrossSqft, 2)} − दरवाज़े/खिड़की ${roundQuantity(wallDeductionSqft, 2)} वर्ग फुट` : undefined,
      })
    }
  }

  if (space.skirting && L > 0 && W > 0) {
    const doorWidths = space.deductions
      .filter((d) => d.kind === 'door')
      .reduce((sum, d) => sum + safeNumber(d.widthFt) * Math.max(0, Math.floor(safeNumber(d.count))), 0)
    skirtingRft = Math.max(0, 2 * (L + W) - doorWidths)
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
    const area = space.counterLengthFt * space.counterWidthFt
    lines.push({ surface: 'counter', label: `${prefix} — प्लेटफॉर्म`, areaSqft: area, productId: space.counterProductId })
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
    if (treadArea > 0) lines.push({ surface: 'tread', label: `${prefix} — ट्रेड (${treads} स्टेप)`, areaSqft: treadArea, productId: s.productId })
    if (riserArea > 0) lines.push({ surface: 'riser', label: `${prefix} — राइजर (${risers} नग)`, areaSqft: riserArea, productId: s.productId })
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
  groutKgPerSqft: number
  groutPackKg: number
  groutProductId: number | null
}

export const DEFAULT_ESTIMATE_CONFIG: EstimateConfig = {
  wastagePct: 8,
  adhesiveBagCoverageSqft: 32.29, // ≈ 3 sq m per 20 kg bag at a 3 mm bed
  adhesiveBedMm: 3,
  adhesiveBagKg: 20,
  adhesiveProductId: null,
  groutKgPerSqft: 0.035, // ≈ 0.38 kg per sq m for 600×600 tiles with a 3 mm joint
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
  const tileArea = tileAreaSqft(product.tileWidthMm, product.tileHeightMm)
  const boxArea = boxCoverageSqft(product)

  if (unit === 'sqft') {
    const pricingQty = ceilTo(withW, 2)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty, pricingUnit: unit, pieces: null, boxes: null, coverageSqft: withW, amountPaise: multiplyToPaise(pricingQty, product.sellingPrice) }
  }
  if (unit === 'sqm') {
    const pricingQty = ceilTo(withW / SQFT_PER_SQM, 2)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty, pricingUnit: unit, pieces: null, boxes: null, coverageSqft: withW, amountPaise: multiplyToPaise(pricingQty, product.sellingPrice) }
  }
  if (unit === 'box') {
    if (!boxArea || boxArea <= 0) return fail('बॉक्स में कितना आता है, यह प्रोडक्ट में भरें')
    const boxes = Math.ceil(withW / boxArea - 1e-9)
    const pieces = product.piecesPerBox ? boxes * product.piecesPerBox : tileArea ? Math.ceil(withW / tileArea - 1e-9) : null
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty: boxes, pricingUnit: unit, pieces, boxes, coverageSqft: boxes * boxArea, amountPaise: multiplyToPaise(boxes, product.sellingPrice) }
  }
  if (unit === 'piece' || unit === 'slab') {
    if (!tileArea || tileArea <= 0) return fail('टाइल/स्लैब की नाप प्रोडक्ट में भरें')
    const pieces = Math.ceil(withW / tileArea - 1e-9)
    return { ok: true, netQty: net, qtyWithWastage: withW, pricingQty: pieces, pricingUnit: unit, pieces, boxes: null, coverageSqft: pieces * tileArea, amountPaise: multiplyToPaise(pieces, product.sellingPrice) }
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
  amountPaise: number
  surfaces: string[]
  warnings: string[]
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

export function computeEstimate(spaces: SpaceInput[], products: EstimatorProduct[], config: EstimateConfig = DEFAULT_ESTIMATE_CONFIG): EstimateResult {
  const computations = spaces.map(computeSpace)
  const productMap = new Map(products.map((p) => [sellableKey(p), p]))
  const groups = new Map<string, MaterialGroup>()
  const unassigned: UnassignedArea[] = []
  const warnings: string[] = []
  const totals = { floorAreaSqft: 0, wallAreaSqft: 0, skirtingRft: 0, counterAreaSqft: 0, backsplashAreaSqft: 0, staircaseAreaSqft: 0, tilingAreaSqft: 0, materialCostPaise: 0, extrasCostPaise: 0, totalCostPaise: 0 }

  for (const comp of computations) {
    if (comp.notes.some((n) => n.includes('बड़ी है'))) warnings.push(`${comp.name}: दरवाज़े/खिड़की की नाप दीवार से बड़ी है`)
    for (const line of comp.lines) {
      if (line.surface === 'floor') totals.floorAreaSqft += line.areaSqft
      else if (line.surface === 'wall') totals.wallAreaSqft += line.areaSqft
      else if (line.surface === 'skirting') totals.skirtingRft += line.runningFt ?? 0
      else if (line.surface === 'counter') totals.counterAreaSqft += line.areaSqft
      else if (line.surface === 'backsplash') totals.backsplashAreaSqft += line.areaSqft
      else if (line.surface === 'tread' || line.surface === 'riser' || line.surface === 'landing' || line.surface === 'cladding') totals.staircaseAreaSqft += line.areaSqft

      const productKey = refKey(line.productId)
      if (productKey == null) {
        unassigned.push({ surface: line.surface, label: line.label, areaSqft: line.areaSqft, runningFt: line.runningFt })
        continue
      }
      const product = productMap.get(productKey)
      if (!product) {
        warnings.push(`${line.label}: चुना गया प्रोडक्ट अब उपलब्ध नहीं है`)
        unassigned.push({ surface: line.surface, label: line.label, areaSqft: line.areaSqft, runningFt: line.runningFt })
        continue
      }
      const req = requirementFor({ areaSqft: line.surface === 'skirting' ? undefined : line.areaSqft, runningFt: line.runningFt }, product, config.wastagePct)
      if (!req.ok) {
        warnings.push(`${line.label} (${product.name}): ${req.reason}`)
        unassigned.push({ surface: line.surface, label: line.label, areaSqft: line.areaSqft, runningFt: line.runningFt })
        continue
      }
      const existing = groups.get(productKey)
      if (existing) {
        existing.netSqft += line.surface === 'skirting' && line.runningFt != null ? 0 : line.areaSqft
        existing.runningFt += line.runningFt ?? 0
        existing.qtyWithWastageSqft += line.areaSqft * (1 + config.wastagePct / 100)
        existing.pricingQty += req.pricingQty
        existing.pieces = (existing.pieces ?? 0) + (req.pieces ?? 0) || existing.pieces
        existing.boxes = (existing.boxes ?? 0) + (req.boxes ?? 0) || existing.boxes
        existing.coverageSqft = existing.coverageSqft != null || req.coverageSqft != null ? (existing.coverageSqft ?? 0) + (req.coverageSqft ?? 0) : null
        existing.amountPaise += req.amountPaise
        existing.surfaces.push(line.label)
      } else {
        groups.set(productKey, {
          productId: product.id,
          variantId: product.variantId ?? null,
          productName: product.name,
          pricingUnit: product.pricingUnit,
          rate: product.sellingPrice,
          netSqft: line.surface === 'skirting' && line.runningFt != null ? 0 : line.areaSqft,
          runningFt: line.runningFt ?? 0,
          qtyWithWastageSqft: line.areaSqft * (1 + config.wastagePct / 100),
          pricingQty: req.pricingQty,
          pieces: req.pieces,
          boxes: req.boxes,
          coverageSqft: req.coverageSqft,
          amountPaise: req.amountPaise,
          surfaces: [line.label],
          warnings: [],
        })
      }
    }
  }

  const materials = [...groups.values()]
  totals.materialCostPaise = materials.reduce((sum, m) => sum + m.amountPaise, 0)

  // Tiling area that adhesive and grout are calculated on: floor + wall + counter + backsplash + staircase tiles.
  totals.tilingAreaSqft = totals.floorAreaSqft + totals.wallAreaSqft + totals.counterAreaSqft + totals.backsplashAreaSqft + totals.staircaseAreaSqft

  const extras: ExtraRequirement[] = []
  if (totals.tilingAreaSqft > 0) {
    const bedFactor = config.adhesiveBedMm > 0 ? config.adhesiveBedMm / 3 : 1
    const adhesiveBags = config.adhesiveBagCoverageSqft > 0 ? Math.ceil((totals.tilingAreaSqft * bedFactor) / config.adhesiveBagCoverageSqft - 1e-9) : 0
    const adhesiveProduct = config.adhesiveProductId != null ? productMap.get(String(config.adhesiveProductId)) : undefined
    const adhesiveAmount = adhesiveProduct ? multiplyToPaise(adhesiveBags, adhesiveProduct.sellingPrice) : 0
    extras.push({
      key: 'adhesive',
      label: 'टाइल एडहेसिव',
      quantity: adhesiveBags,
      unit: 'बैग',
      amountPaise: adhesiveAmount,
      note: `${config.adhesiveBagKg} किलो बैग, ${config.adhesiveBedMm} मिमी बेड, 1 बैग ≈ ${config.adhesiveBagCoverageSqft} वर्ग फुट`,
    })

    const groutKg = totals.tilingAreaSqft * config.groutKgPerSqft
    const groutPacks = config.groutPackKg > 0 ? Math.ceil(groutKg / config.groutPackKg - 1e-9) : 0
    const groutProduct = config.groutProductId != null ? productMap.get(String(config.groutProductId)) : undefined
    const groutAmount = groutProduct ? multiplyToPaise(groutPacks, groutProduct.sellingPrice) : 0
    extras.push({
      key: 'grout',
      label: 'ग्राउट',
      quantity: groutPacks,
      unit: `पैक (${config.groutPackKg} किलो)`,
      amountPaise: groutAmount,
      note: `लगभग ${roundQuantity(groutKg, 1)} किलो — ${config.groutKgPerSqft} किलो प्रति वर्ग फुट`,
    })
  }
  totals.extrasCostPaise = extras.reduce((sum, e) => sum + e.amountPaise, 0)
  totals.totalCostPaise = totals.materialCostPaise + totals.extrasCostPaise

  warnings.push('यह अनुमानित सामग्री गणना है — कटिंग लेआउट और नाप साइट पर जांचकर पक्का करें')

  return { spaces: computations, materials, unassigned, extras, totals, warnings }
}
