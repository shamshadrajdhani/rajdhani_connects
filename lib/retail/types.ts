export const PRICING_UNITS = ['sqft', 'sqm', 'rft', 'rm', 'piece', 'box', 'slab', 'kg', 'bag'] as const
export type PricingUnit = (typeof PRICING_UNITS)[number]

export const UNIT_LABELS: Record<PricingUnit, { hi: string; en: string; short: string }> = {
  sqft: { hi: 'वर्ग फुट', en: 'Square feet', short: 'sq ft' },
  sqm: { hi: 'वर्ग मीटर', en: 'Square metres', short: 'sq m' },
  rft: { hi: 'रनिंग फुट', en: 'Running feet', short: 'r ft' },
  rm: { hi: 'रनिंग मीटर', en: 'Running metres', short: 'r m' },
  piece: { hi: 'नग', en: 'Pieces', short: 'pcs' },
  box: { hi: 'बॉक्स', en: 'Boxes', short: 'box' },
  slab: { hi: 'स्लैब', en: 'Slabs', short: 'slab' },
  kg: { hi: 'किलो', en: 'Kilograms', short: 'kg' },
  bag: { hi: 'बैग', en: 'Bags', short: 'bag' },
}

export function isPricingUnit(value: unknown): value is PricingUnit {
  return typeof value === 'string' && (PRICING_UNITS as readonly string[]).includes(value)
}

export interface PackSpec {
  pricingUnit: PricingUnit
  piecesPerBox?: number | null
  coveragePerBoxSqft?: number | null
  sizeWidthFt?: number | null
  sizeHeightFt?: number | null
  areaRateSqft?: number | null
  areaBilling?: boolean
  tileWidthMm?: number | null
  tileHeightMm?: number | null
}

/** A product (or variant) as needed by billing and the house estimator. */
export interface RetailProduct extends PackSpec {
  id: number
  categoryId: number | null
  variantId: number | null
  name: string
  hindiName: string | null
  aliases: string | null
  brand: string | null
  unit: string | null
  subcategory: string | null
  material: string | null
  colour: string | null
  finish: string | null
  thicknessMm: number | null
  purchasePrice: number
  sellingPrice: number
  rate: number
  stockQty: number
  minStock: number
  taxRatePct: number
  imageUrl: string | null
  textureUrl: string | null
  description: string | null
  rewardPoints: number | null
  schemeLabel?: string | null
  displayOrder?: number
  status: 'active' | 'inactive'
  categoryName?: string | null
  categoryHindiName?: string | null
  categorySlug?: string | null
  categoryImage?: string | null
  variantLabel?: string | null
  variantCount?: number
}

export interface CategoryCard {
  id: number
  slug: string
  name: string
  hindiName: string | null
  imageUrl: string | null
  productCount: number
  status: 'active' | 'inactive'
  displayOrder: number
}

export interface CustomerRecord {
  id: number
  name: string
  mobile: string | null
  address: string | null
  photoUrl: string | null
  notes: string | null
  outstandingPaise: number
  totalBilledPaise?: number
  createdAt?: string
}

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank' | 'other'
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'नकद',
  upi: 'UPI',
  card: 'कार्ड',
  bank: 'बैंक',
  other: 'अन्य',
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && value in PAYMENT_METHOD_LABELS
}
