/** Rupee amounts are stored as numbers in MySQL and calculated in integer paise so totals never drift. */

function roundDecimal(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** decimals
  // toPrecision(12) removes binary float noise such as 1.005 * 100 = 100.49999999999999.
  const scaled = Number((Math.abs(value) * factor).toPrecision(12))
  return (Math.sign(value) * Math.round(scaled)) / factor
}

export function roundMoney(value: number): number {
  return roundDecimal(value, 2)
}

export function roundQuantity(value: number, decimals = 3): number {
  return roundDecimal(value, decimals)
}

/** Converts a rupee amount (number or decimal string from MySQL) to integer paise. */
export function toPaise(value: number | string | null | undefined): number {
  const n = typeof value === 'string' ? Number.parseFloat(value) : Number(value ?? 0)
  if (!Number.isFinite(n)) return 0
  const scaled = Number((Math.abs(n) * 100).toPrecision(12))
  return Math.sign(n) * Math.round(scaled)
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100
}

/** qty (in a pricing unit) × rate (rupees per pricing unit) → integer paise, rounded half up. */
export function multiplyToPaise(qty: number, rate: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(rate)) return 0
  const scaled = Number((Math.abs(qty) * Math.abs(rate) * 100).toPrecision(12))
  const sign = Math.sign(qty) * Math.sign(rate)
  return sign * Math.round(scaled)
}

export function formatINR(value: number | string | null | undefined, options: { paise?: boolean } = {}): string {
  const n = Number(value ?? 0)
  const safe = Number.isFinite(n) ? n : 0
  const whole = Math.abs(safe % 1) < 0.005
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: options.paise || !whole ? 2 : 0,
    maximumFractionDigits: 2,
  })}`
}

export type DiscountInput = { type: 'amount' | 'percent'; value: number }

export interface TaxedLineAmount {
  /** Line amount in paise after line-level discount, before tax and before bill-level discount. */
  amountPaise: number
  /** GST percentage for this line (0 when tax is not used). */
  taxRatePct: number
}

export interface InvoiceTotals {
  subtotalPaise: number
  chargesPaise: number
  discountPaise: number
  taxPaise: number
  totalPaise: number
  receivedPaise: number
  balancePaise: number
  paymentStatus: 'paid' | 'partial' | 'credit'
}

/**
 * Deterministic invoice maths. The bill-level discount is spread across lines in proportion to
 * their amount, and tax is computed on each line's discounted share so the visible line taxes
 * always add up to the invoice tax.
 */
export function computeInvoiceTotals(input: {
  lines: TaxedLineAmount[]
  discount?: DiscountInput | null
  received?: number
  taxEnabled?: boolean
  charges?: { loading?: number; unloading?: number; transport?: number }
}): InvoiceTotals {
  const lines = input.lines.length > 0 ? input.lines : []
  const subtotalPaise = lines.reduce((sum, line) => sum + Math.max(0, Math.round(line.amountPaise)), 0)

  let discountPaise = 0
  if (input.discount && input.discount.value > 0) {
    if (input.discount.type === 'percent') {
      discountPaise = Math.round((subtotalPaise * Math.min(100, input.discount.value)) / 100)
    } else {
      discountPaise = toPaise(input.discount.value)
    }
  }
  discountPaise = Math.min(Math.max(0, discountPaise), subtotalPaise)

  let taxPaise = 0
  if (input.taxEnabled !== false && subtotalPaise > 0) {
    for (const line of lines) {
      const amount = Math.max(0, Math.round(line.amountPaise))
      const taxRateBps = Math.round((line.taxRatePct || 0) * 100)
      if (amount === 0 || taxRateBps <= 0) continue
      // taxable = amount × (subtotal − discount) / subtotal, tax = taxable × bps / 10000
      const numerator = amount * (subtotalPaise - discountPaise) * taxRateBps
      const denominator = subtotalPaise * 10000
      taxPaise += Math.round(numerator / denominator)
    }
  }

  const chargesPaise = ['loading', 'unloading', 'transport'].reduce((sum, key) => sum + Math.max(0, toPaise(input.charges?.[key as 'loading' | 'unloading' | 'transport'])), 0)
  const totalPaise = subtotalPaise - discountPaise + taxPaise + chargesPaise
  const receivedPaise = Math.min(totalPaise, Math.max(0, toPaise(input.received ?? 0)))
  const balancePaise = totalPaise - receivedPaise
  const paymentStatus: InvoiceTotals['paymentStatus'] = receivedPaise <= 0 ? 'credit' : balancePaise <= 0 ? 'paid' : 'partial'

  return { subtotalPaise, chargesPaise, discountPaise, taxPaise, totalPaise, receivedPaise, balancePaise, paymentStatus }
}
