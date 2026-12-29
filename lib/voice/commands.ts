import { sellableKey } from '@/lib/retail/estimate'
import type { CustomerRecord, PaymentMethod, PricingUnit, RetailProduct } from '@/lib/retail/types'
import { classifyVoiceTokens, extractNumbers, type ClassifiedTokens, type SpokenNumber } from './numbers'
import { normalizeVoiceText } from './text'

const pad = (text: string) => ` ${text} `

function hasAny(query: string, phrases: string[]): boolean {
  const padded = pad(query)
  return phrases.some((phrase) => padded.includes(` ${normalizeVoiceText(phrase)} `))
}

// ---------------------------------------------------------------------------
// Units and dimensions
// ---------------------------------------------------------------------------

const UNIT_PHRASES: { unit: PricingUnit; phrases: string[] }[] = [
  { unit: 'sqft', phrases: ['स्क्वायर फीट', 'स्क्वेयर फीट', 'स्क्वायर फिट', 'वर्ग फुट', 'वर्गफुट', 'sqft', 'sq ft', 'square feet', 'square foot'] },
  { unit: 'sqm', phrases: ['स्क्वायर मीटर', 'स्क्वेयर मीटर', 'वर्ग मीटर', 'sqm', 'sq m', 'square meter', 'square metre'] },
  { unit: 'rft', phrases: ['रनिंग फीट', 'रनिंग फुट', 'रनिंग फिट', 'rft', 'running feet'] },
  { unit: 'rm', phrases: ['रनिंग मीटर', 'rm', 'running meter', 'running metre'] },
  { unit: 'box', phrases: ['बॉक्स', 'बोक्स', 'पेटी', 'box', 'boxes'] },
  { unit: 'piece', phrases: ['पीस', 'नग', 'टुकडे', 'pcs', 'pieces', 'piece', 'nos'] },
  { unit: 'slab', phrases: ['स्लैब', 'slabs', 'slab'] },
  { unit: 'kg', phrases: ['किलो', 'kilograms', 'kilo', 'kg'] },
  { unit: 'bag', phrases: ['बैग', 'बोरी', 'bags', 'bag'] },
]

const UNIT_WORD_SET = new Set<string>()

export function findBillingUnit(tokens: string[]): { unit: PricingUnit; start: number; end: number } | null {
  const phraseTokens = UNIT_PHRASES.flatMap((entry) =>
    entry.phrases.map((phrase) => ({ unit: entry.unit, parts: normalizeVoiceText(phrase).split(' ') })),
  ).sort((a, b) => b.parts.length - a.parts.length)
  for (const entry of phraseTokens) {
    for (const part of entry.parts) UNIT_WORD_SET.add(part)
    for (let i = 0; i <= tokens.length - entry.parts.length; i++) {
      let matched = true
      for (let j = 0; j < entry.parts.length; j++) {
        if (tokens[i + j] !== entry.parts[j]) {
          matched = false
          break
        }
      }
      if (matched) return { unit: entry.unit, start: i, end: i + entry.parts.length - 1 }
    }
  }
  return null
}

const DIM_WORDS = new Set(['बाई', 'by', 'x'])

/** Finds "2 बाई 2" / "2 by 4" size phrases; returns millimetres (feet for small numbers, mm for large). */
export function findDimensions(tokens: string[], numbers: SpokenNumber[]): { dimsMm: [number, number] | null; indices: Set<number>; feet: [number, number] | null } {
  const indices = new Set<number>()
  for (let i = 0; i < numbers.length - 1; i++) {
    const a = numbers[i]
    const b = numbers[i + 1]
    const between = tokens.slice(a.end + 1, b.start)
    if (between.length === 1 && DIM_WORDS.has(between[0]) && a.value > 0 && b.value > 0) {
      const toFeet = (v: number) => (v >= 100 ? v / 304.8 : v)
      const feet: [number, number] = [toFeet(a.value), toFeet(b.value)]
      const toMm = (v: number, raw: number) => (raw >= 100 ? v : v * 304.8)
      for (let k = a.start; k <= b.end; k++) indices.add(k)
      return { dimsMm: [toMm(a.value, a.value), toMm(b.value, b.value)], feet, indices }
    }
  }
  return { dimsMm: null, indices, feet: null }
}

// ---------------------------------------------------------------------------
// Product matching
// ---------------------------------------------------------------------------

const PRODUCT_STOPWORDS = new Set([
  'के', 'का', 'की', 'को', 'में', 'से', 'पर', 'नाम', 'बिल', 'बनाओ', 'बनाना', 'बना', 'दो', 'और', 'जोड', 'जोडो', 'जोड़ना', 'हटा', 'हटाओ',
  'पिछला', 'पिछले', 'सामान', 'मात्रा', 'कर', 'करो', 'दिखाओ', 'दिखा', 'फाइनल', 'रुपये', 'रुपए', 'रुपया', 'डिस्काउंट', 'छूट', 'जमा', 'दिए', 'दिया',
  'है', 'हैं', 'हो', 'ने', 'लिया', 'लिए', 'वाली', 'वाला', 'वाले', 'कितने', 'कितना', 'बताओ', 'लगाओ', 'कम', 'ज्यादा', 'प्रतिशत', 'परसेंट', 'आज',
  'इस', 'उस', 'बाकी', 'उधार', 'रख', 'रखो', 'जाए', 'जाता', 'उसमें', 'इसमें', 'फिर', 'नया', 'नए', 'जो', 'वह', 'यह', 'भी', 'तो', 'लेना', 'देना',
  'आए', 'आया', 'हुए', 'हुआ', 'कौन', 'सा', 'सी', 'सबसे', 'ज्यादा', 'बिकी', 'बिका', 'दिखाओ', 'स्टॉक', 'भाव', 'रेट', 'कीमत', 'लगानी', 'चाहिए',
])

function productKeywords(product: Pick<RetailProduct, 'name' | 'hindiName' | 'aliases' | 'brand'>): string[] {
  const words = new Set<string>()
  const add = (text: string | null | undefined) => {
    if (!text) return
    for (const token of normalizeVoiceText(text).split(/[\s,/|]+/)) {
      if (token.length < 2) continue
      words.add(token)
    }
  }
  // Latin product names: split camel-case/digits so "600x600" still gives usable tokens.
  const name = product.name.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2')
  add(name.replace(/x/g, ' '))
  add(product.hindiName)
  if (product.aliases) {
    for (const alias of product.aliases.split(/[,|]/)) add(alias)
  }
  add(product.brand)
  return [...words].filter((w) => !PRODUCT_STOPWORDS.has(w) && !/^\d+$/.test(w))
}

export interface ProductMatchResult {
  confident: RetailProduct | null
  candidates: { product: RetailProduct; score: number }[]
}

export function matchProducts(query: string, products: RetailProduct[], dimsMm: [number, number] | null = null): ProductMatchResult {
  const queryTokens = new Set(normalizeVoiceText(query).split(' ').filter(Boolean))
  if (queryTokens.size === 0) return { confident: null, candidates: [] }
  const scored: { product: RetailProduct; score: number }[] = []

  for (const product of products) {
    let score = 0
    for (const keyword of productKeywords(product)) {
      if (queryTokens.has(keyword)) score += keyword.length >= 4 ? 3 : 2
    }
    if (dimsMm && product.tileWidthMm && product.tileHeightMm) {
      const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(12, b * 0.06)
      const matches =
        (near(product.tileWidthMm, dimsMm[0]) && near(product.tileHeightMm, dimsMm[1])) ||
        (near(product.tileWidthMm, dimsMm[1]) && near(product.tileHeightMm, dimsMm[0]))
      if (matches) score += 5
      else if (score > 0) score -= 1
    }
    if (score > 0) scored.push({ product, score })
  }

  scored.sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
  const top = scored[0]
  const second = scored[1]
  if (!top || top.score < 3) return { confident: null, candidates: [] }
  const confident = !second || second.score <= top.score * 0.5 || top.score - second.score >= 3
  if (confident) return { confident: top.product, candidates: [top] }
  const cutoff = top.score * 0.6
  return { confident: null, candidates: scored.filter((s) => s.score >= cutoff).slice(0, 6) }
}

// ---------------------------------------------------------------------------
// Customer matching
// ---------------------------------------------------------------------------

export function matchCustomers(query: string, customers: Pick<CustomerRecord, 'id' | 'name' | 'mobile'>[]): { confident: CustomerRecord | null; candidates: CustomerRecord[] } {
  const tokens = normalizeVoiceText(query).split(' ').filter(Boolean)
  const tokenSet = new Set(tokens)
  const compact = tokens.join('')
  const scored: { customer: CustomerRecord; score: number }[] = []

  for (const customer of customers) {
    let score = 0
    const nameTokens = normalizeVoiceText(customer.name).split(' ').filter((t) => t.length >= 2)
    if (nameTokens.length > 0 && pad(tokens.join(' ')).includes(` ${nameTokens.join(' ')} `)) score += 8
    for (const token of nameTokens) if (tokenSet.has(token)) score += 3
    const mobile = (customer.mobile ?? '').replace(/\D/g, '')
    if (mobile.length >= 10 && compact.includes(mobile.slice(-10))) score += 10
    if (score > 0) scored.push({ customer: customer as CustomerRecord, score })
  }
  scored.sort((a, b) => b.score - a.score || a.customer.name.localeCompare(b.customer.name))
  const top = scored[0]
  const second = scored[1]
  if (!top || top.score < 3) return { confident: null, candidates: [] }
  if (second && second.score >= top.score) {
    return { confident: null, candidates: scored.filter((s) => s.score === top.score).slice(0, 6).map((s) => s.customer) }
  }
  return { confident: top.customer, candidates: [top.customer] }
}

// ---------------------------------------------------------------------------
// Billing commands
// ---------------------------------------------------------------------------

export type BillingCommand =
  | { type: 'remove_last'; say: string }
  | { type: 'clear_bill'; say: string }
  | { type: 'set_quantity'; productId: number | null; variantId: number | null; quantity: number; unit: PricingUnit | null; say: string }
  | { type: 'discount'; amount: number; percent: number; say: string }
  | { type: 'payment'; amount: number; say: string }
  | { type: 'udhar'; say: string }
  | { type: 'finalize_bill'; say: string }
  | { type: 'set_customer'; customerId: number; say: string }
  | { type: 'choose_customer'; customerIds: number[]; say: string }
  | { type: 'new_customer'; name: string; mobile: string | null; say: string }
  | { type: 'add_item'; productId: number; variantId: number | null; quantity: number; unit: PricingUnit; say: string; customerId?: number }
  | { type: 'choose_product'; productIds: string[]; quantity: number | null; unit: PricingUnit | null; dims: [number, number] | null; say: string; customerId?: number }
  | { type: 'clarify'; question: string; say: string }
  | { type: 'unknown'; say: string }

interface BillParserContext {
  products: RetailProduct[]
  customers: Pick<CustomerRecord, 'id' | 'name' | 'mobile'>[]
  activeCustomerId?: number | null
}

function pickQuantity(numbers: SpokenNumber[], unitHit: ReturnType<typeof findBillingUnit>, usedIndices: Set<number>): number | null {
  if (unitHit) {
    const before = numbers.filter((n) => n.end < unitHit.start && !usedIndices.has(n.start)).sort((a, b) => b.end - a.end)
    const nearest = before.find((n) => unitHit.start - n.end <= 3) ?? before[0]
    if (nearest) return nearest.value
    const after = numbers.find((n) => n.start > unitHit.end && !usedIndices.has(n.start))
    return after?.value ?? null
  }
  const free = numbers.find((n) => !usedIndices.has(n.start))
  return free?.value ?? null
}

/** Removes number / unit / filler tokens so only the product description remains. */
function productQueryFromTokens(tokens: string[], classified: ClassifiedTokens, numbers: SpokenNumber[], dimsIndices: Set<number>, unitHit: ReturnType<typeof findBillingUnit>, extraSkip: Set<string>): string {
  const skip = new Set<number>()
  for (const n of numbers) for (let i = n.start; i <= n.end; i++) skip.add(i)
  for (const i of dimsIndices) skip.add(i)
  if (unitHit) for (let i = unitHit.start; i <= unitHit.end; i++) skip.add(i)
  return tokens
    .filter((token, i) => {
      if (skip.has(i)) return false
      if (DIM_WORDS.has(token)) return false
      if (UNIT_WORD_SET.has(token)) return false
      if (PRODUCT_STOPWORDS.has(token)) return false
      if (extraSkip.has(token)) return false
      return true
    })
    .join(' ')
}

function extractSpokenCustomerName(tokens: string[]): { name: string; mobile: string | null; skipTokens: Set<string> } | null {
  const skipFiller = new Set(['नया', 'नए', 'बिल', 'बनाओ', 'बनाना', 'का', 'की', 'के', 'नाम', 'के नाम', 'फाइनल', 'दिखाओ', 'जो', 'यह', 'इस', 'और'])
  const nameTokens: string[] = []
  const mobile = tokens.find((t) => /^\d{10}$/.test(t)) ?? null

  const naamIdx = tokens.findIndex((t, i) => t === 'नाम' && (tokens[i - 1] === 'के' || tokens[i + 1] === 'का' || tokens[i + 1] === 'की'))
  if (naamIdx > 0) {
    for (let i = 0; i < naamIdx; i++) {
      if (tokens[i] === 'के') break
      if (!skipFiller.has(tokens[i])) nameTokens.push(tokens[i])
    }
  } else if (mobile) {
    for (const token of tokens) {
      if (/^\d+$/.test(token)) continue
      if (!skipFiller.has(token) && token.length >= 2) nameTokens.push(token)
    }
  } else {
    const neIdx = tokens.indexOf('ने')
    if (neIdx > 0) {
      for (let i = 0; i < neIdx; i++) if (!skipFiller.has(tokens[i]) && !/^\d+$/.test(tokens[i])) nameTokens.push(tokens[i])
    } else {
      const billIdx = tokens.findIndex((t, i) => t === 'बिल' && (tokens[i - 1] === 'का' || tokens[i - 1] === 'की'))
      if (billIdx >= 2) {
        for (let i = 0; i < billIdx - 1; i++) if (!skipFiller.has(tokens[i])) nameTokens.push(tokens[i])
      }
    }
  }
  if (nameTokens.length === 0 && !mobile) return null
  return { name: nameTokens.slice(0, 3).join(' '), mobile, skipTokens: new Set(nameTokens) }
}

export function parseBillingCommand(raw: string, ctx: BillParserContext): BillingCommand {
  const classified = classifyVoiceTokens(raw)
  const tokens = classified.tokens
  const query = tokens.join(' ')
  const numbers = extractNumbers(classified)
  const unitHit = findBillingUnit(tokens)
  const dims = findDimensions(tokens, numbers)

  if (hasAny(query, ['बिल साफ', 'सब हटा दो', 'सब मिटा दो', 'पूरा बिल साफ', 'clear bill', 'सब हटाओ'])) {
    return { type: 'clear_bill', say: 'बिल खाली कर दिया' }
  }
  if (hasAny(query, ['हटा दो', 'हटाओ', 'मिटा दो', 'remove', 'delete']) && hasAny(query, ['पिछला', 'पिछले', 'आखिरी', 'आखरी', 'last', 'सामान', 'आइटम'])) {
    return { type: 'remove_last', say: 'पिछला सामान हटा दिया' }
  }

  // Customer named in the sentence.
  const spoken = extractSpokenCustomerName(tokens)

  // Quantity correction: "मात्रा बीस बॉक्स कर दो".
  if (hasAny(query, ['मात्रा', 'क्वांटिटी', 'quantity']) && numbers.length > 0) {
    const qty = pickQuantity(numbers, unitHit, dims.indices) ?? numbers[0].value
    const productQuery = productQueryFromTokens(tokens, classified, numbers, dims.indices, unitHit, spoken?.skipTokens ?? new Set())
    const match = productQuery ? matchProducts(productQuery, ctx.products, dims.dimsMm) : { confident: null, candidates: [] }
    return {
      type: 'set_quantity',
      productId: match.confident?.id ?? null,
      variantId: match.confident?.variantId ?? null,
      quantity: qty,
      unit: unitHit?.unit ?? null,
      say: `मात्रा ${qty} ${unitHit ? '' : 'कर दी'}`.trim(),
    }
  }

  if (hasAny(query, ['डिस्काउंट', 'छूट', 'discount', 'कम कर दो', 'कम करो'])) {
    if (numbers.length === 0) return { type: 'clarify', question: 'कितना डिस्काउंट?', say: 'कितने रुपये या कितने प्रतिशत डिस्काउंट?' }
    if (hasAny(query, ['प्रतिशत', 'परसेंट', 'percent', '%'])) {
      return { type: 'discount', amount: 0, percent: numbers[0].value, say: `${numbers[0].value} प्रतिशत डिस्काउंट लगा दिया` }
    }
    return { type: 'discount', amount: numbers[0].value, percent: 0, say: `${numbers[0].value} रुपये का डिस्काउंट लगा दिया` }
  }

  if (hasAny(query, ['जमा', 'दिया', 'दिए', 'भुगतान', 'payment', 'एडवांस', 'advance', 'पैसे दिए', 'पैसे दिया']) && numbers.length > 0) {
    const amount = numbers[0].value
    return { type: 'payment', amount, say: `${amount} रुपये जमा दर्ज किए` }
  }

  if (hasAny(query, ['उधार', 'बाकी', 'बकाया', 'credit']) && hasAny(query, ['रख', 'रखो', 'रख दो', 'छोड', 'छोड़ो', 'रहने', 'लिख'])) {
    return { type: 'udhar', say: 'बाकी पैसा उधार रख दिया' }
  }

  if (hasAny(query, ['फाइनल', 'final', 'बिल दिखाओ', 'बिल दिखा', 'बिल बना दो', 'बिल पक्का', 'पक्का बिल', 'बिल फाइनल'])) {
    return { type: 'finalize_bill', say: 'फाइनल बिल तैयार है, जांच कर पक्का करें' }
  }

  // Item with quantity + product.
  const qty = pickQuantity(numbers, unitHit, dims.indices)
  const productQuery = productQueryFromTokens(tokens, classified, numbers, dims.indices, unitHit, spoken?.skipTokens ?? new Set())
  const match = productQuery ? matchProducts(productQuery, ctx.products, dims.dimsMm) : { confident: null, candidates: [] }
  const customerMatch = spoken ? matchCustomers(spoken.name, ctx.customers) : null

  if (qty !== null && (match.confident || match.candidates.length > 0)) {
    const customerId = customerMatch?.confident?.id
    if (match.confident) {
      const unit = unitHit?.unit ?? match.confident.pricingUnit
      return {
        type: 'add_item',
        productId: match.confident.id,
        variantId: match.confident.variantId ?? null,
        quantity: qty,
        unit,
        customerId,
        say: `${match.confident.hindiName || match.confident.name} — ${qty} जोड़ दिया`,
      }
    }
    return {
      type: 'choose_product',
      productIds: match.candidates.map((c) => sellableKey(c.product)),
      quantity: qty,
      unit: unitHit?.unit ?? null,
      dims: dims.feet,
      customerId,
      say: 'एक से ज़्यादा सामान मिले हैं, सही तस्वीर चुनें',
    }
  }

  if (!match.confident && match.candidates.length > 0) {
    return {
      type: 'choose_product',
      productIds: match.candidates.map((c) => sellableKey(c.product)),
      quantity: qty,
      unit: unitHit?.unit ?? null,
      dims: dims.feet,
      customerId: customerMatch?.confident?.id,
      say: 'एक से ज़्यादा सामान मिले हैं, सही तस्वीर चुनें',
    }
  }

  if (match.confident && qty === null) {
    return { type: 'clarify', question: `कितनी मात्रा ${unitHit ? '' : 'और किस यूनिट में'}?`.trim(), say: `${match.confident.hindiName || match.confident.name} की मात्रा बताइए` }
  }

  // Only a customer was named: "रमेश के नाम का बिल बनाओ".
  if (spoken) {
    if (customerMatch?.confident) return { type: 'set_customer', customerId: customerMatch.confident.id, say: `${customerMatch.confident.name} का नाम बिल पर लगा दिया` }
    if (customerMatch && customerMatch.candidates.length > 1) {
      return { type: 'choose_customer', customerIds: customerMatch.candidates.map((c) => c.id), say: 'एक से ज़्यादा ग्राहक मिले, सही ग्राहक चुनें' }
    }
    if (/^\d{10}$/.test(spoken.mobile ?? '') || spoken.name) {
      return { type: 'new_customer', name: spoken.name, mobile: spoken.mobile, say: `${spoken.name || 'नया ग्राहक'} सूची में नहीं है — नया ग्राहक जोड़ें` }
    }
  }

  return { type: 'unknown', say: 'यह समझ नहीं आया, फिर से बोलिए या बटन दबाइए' }
}

// ---------------------------------------------------------------------------
// Shop-wide commands (dashboard voice button, reports, stock)
// ---------------------------------------------------------------------------

export type ShopCommand =
  | { type: 'navigate'; href: string; say: string }
  | { type: 'price'; productId: number; variantId: number | null; say: string }
  | { type: 'choose_product'; productIds: string[]; say: string }
  | { type: 'outstanding'; customerId: number; say: string }
  /** These two change records, so the caller must show them and wait for a confirming tap. */
  | { type: 'stock_change'; productId: number; variantId: number | null; mode: 'add' | 'remove'; quantity: number; unit: PricingUnit; say: string }
  | { type: 'record_payment'; customerId: number; amount: number; method: PaymentMethod; say: string }
  | { type: 'report'; question: ReportQuestion; period: 'today' | 'week' | 'month' | 'year'; say: string }
  | { type: 'unknown'; say: string }

export type ReportQuestion = 'sales' | 'received' | 'outstanding' | 'low_stock' | 'top_product' | 'profit'

const REPORT_RULES: { question: ReportQuestion; phrases: string[] }[] = [
  { question: 'profit', phrases: ['मुनाफा', 'मुनाफ़ा', 'फायदा', 'प्रॉफिट', 'profit'] },
  { question: 'top_product', phrases: ['सबसे ज्यादा', 'सबसे ज़्यादा', 'कौन सी टाइल बिकी', 'क्या बिका'] },
  { question: 'low_stock', phrases: ['खत्म', 'ख़त्म', 'कम स्टॉक', 'स्टॉक कम', 'कमी'] },
  { question: 'received', phrases: ['पैसा आया', 'पैसे आए', 'पैसे मिले', 'पैसा मिला', 'कितना जमा', 'कितने जमा', 'जमा हुए'] },
  { question: 'outstanding', phrases: ['कुल बाकी', 'कुल उधार', 'कितना उधार', 'कितना बाकी', 'किस किस का पैसा', 'किसका पैसा', 'कितना लेना'] },
  { question: 'sales', phrases: ['बिक्री', 'कितना बिका', 'सेल', 'sale', 'sales'] },
]

const NAV_RULES: { href: string; label: string; phrases: string[] }[] = [
  { href: '/admin/estimator', label: 'मकान का हिसाब', phrases: ['मकान का हिसाब', 'मकान का हिसाब लगाओ', 'घर का हिसाब', 'एस्टीमेट', 'अनुमान', 'मकान'] },
  { href: '/admin/billing', label: 'नया बिल', phrases: ['नया बिल', 'नया बिल बनाओ', 'बिल बनाओ', 'बिलिंग', 'बिल बनाना'] },
  { href: '/admin/bills', label: 'पुराने बिल', phrases: ['पुराने बिल', 'पुराना बिल', 'बिल दिखाओ', 'बिल की लिस्ट', 'बिल लिस्ट', 'सारे बिल'] },
  { href: '/admin/inventory', label: 'स्टॉक', phrases: ['स्टॉक', 'stock', 'माल', 'गोदाम', 'सामान आया', 'कमी'] },
  { href: '/admin/contractors', label: 'ठेकेदार', phrases: ['ठेकेदार', 'कांट्रैक्टर', 'कॉन्ट्रैक्टर', 'contractor'] },
  { href: '/admin/rewards-engine', label: 'इनाम', phrases: ['इनाम', 'रिवार्ड', 'रिवॉर्ड', 'गिफ्ट', 'पॉइंट', 'reward'] },
  { href: '/admin/customers', label: 'ग्राहक', phrases: ['ग्राहक', 'कस्टमर', 'customer', 'ग्राहकों'] },
  { href: '/admin/accounts', label: 'पैसे का हिसाब', phrases: ['पैसे का हिसाब', 'पैसा', 'हिसाब किताब', 'खाता', 'लेनदेन', 'आज किस किस का पैसा', 'वसूली'] },
  { href: '/admin/reports', label: 'रिपोर्ट', phrases: ['रिपोर्ट', 'report', 'बिक्री', 'कितना बिका', 'सबसे ज्यादा', 'कौन सी टाइल बिकी'] },
  { href: '/admin/products', label: 'सामान', phrases: ['सामान', 'प्रोडक्ट', 'product', 'कैटलॉग', 'दुकान'] },
  { href: '/admin/dashboard', label: 'डैशबोर्ड', phrases: ['डैशबोर्ड', 'dashboard', 'होम', 'मुख्य'] },
]

export function spokenPaymentMethod(query: string): PaymentMethod | null {
  const methods: [PaymentMethod, string[]][] = [
    ['upi', ['upi', 'यूपीआई', 'यूपी आई', 'फोनपे', 'phonepe', 'paytm', 'paytm से', 'गूगल पे', 'google pay']],
    ['bank', ['bank', 'बैंक', 'neft', 'rtgs', 'imps']],
    ['card', ['card', 'कार्ड']],
    ['cash', ['cash', 'नकद', 'कैश']],
  ]
  const matches = methods.filter(([, phrases]) => hasAny(query, phrases))
  return matches.length === 1 ? matches[0][0] : null
}

export function parseShopCommand(raw: string, ctx: BillParserContext): ShopCommand {
  const classified = classifyVoiceTokens(raw)
  const tokens = classified.tokens
  const query = tokens.join(' ')
  const numbers = extractNumbers(classified)
  const unitHit = findBillingUnit(tokens)
  const dims = findDimensions(tokens, numbers)

  if (hasAny(query, ['भाव', 'रेट', 'कीमत', 'price', 'कितने का'])) {
    const productQuery = productQueryFromTokens(tokens, classified, numbers, dims.indices, unitHit, new Set())
    const match = matchProducts(productQuery, ctx.products, dims.dimsMm)
    if (match.confident) return { type: 'price', productId: match.confident.id, variantId: match.confident.variantId ?? null, say: `${match.confident.hindiName || match.confident.name} का भाव बताया जा रहा है` }
    if (match.candidates.length > 0) return { type: 'choose_product', productIds: match.candidates.map((c) => sellableKey(c.product)), say: 'कौन सा सामान? तस्वीर चुनें' }
    return { type: 'unknown', say: 'कौन सा सामान? नाम फिर से बोलिए' }
  }

  const customer = matchCustomers(query, ctx.customers)
  const amounts = numbers.filter((n) => n.value > 0 && n.value < 100_000_000 && !dims.indices.has(n.start))
  if (customer.confident && amounts.length > 0 && hasAny(query, ['जमा', 'दिए', 'दिया', 'मिले', 'मिला', 'भुगतान', 'payment'])) {
    const method = spokenPaymentMethod(query)
    if (!method) return { type: 'unknown', say: 'भुगतान का तरीका बताइए — नकद, UPI, बैंक या कार्ड। पूरा वाक्य फिर बोलें।' }
    const amount = amounts[0].value
    return { type: 'record_payment', customerId: customer.confident.id, amount, method, say: `${customer.confident.name} से ${amount} रुपये ${method} से मिले। सही है तो हरा बटन दबाएं` }
  }

  const removing = hasAny(query, ['घटा', 'घटाओ', 'घटा दो', 'निकालो', 'निकाल दो', 'टूट', 'टूटा', 'टूटे', 'टूटी', 'खराब'])
  const adding = hasAny(query, ['आया', 'आए', 'आई', 'आयी', 'जोड', 'जोडो', 'जोड दो', 'चढाओ', 'चढा दो'])
  if ((removing || adding) && amounts.length > 0) {
    const quantity = pickQuantity(numbers, unitHit, dims.indices)
    const match = matchProducts(productQueryFromTokens(tokens, classified, numbers, dims.indices, unitHit, new Set()), ctx.products, dims.dimsMm)
    if (match.confident && quantity) {
      const p = match.confident
      return {
        type: 'stock_change', productId: p.id, variantId: p.variantId ?? null, mode: removing ? 'remove' : 'add', quantity, unit: unitHit?.unit ?? p.pricingUnit,
        say: `${p.hindiName || p.name} ${quantity} ${removing ? 'घटाना' : 'जोड़ना'} है। सही है तो हरा बटन दबाएं`,
      }
    }
    return { type: 'unknown', say: match.candidates.length > 0 ? 'एक जैसे कई सामान हैं, पूरा नाम बोलिए' : 'कौन सा सामान? नाम और मात्रा फिर से बोलिए' }
  }

  if (!customer.confident) {
    const report = REPORT_RULES.find((rule) => hasAny(query, rule.phrases))
    if (report) {
      if (hasAny(query, ['कल', 'परसों'])) return { type: 'unknown', say: 'आज, हफ्ता, महीना या साल पूछिए' }
      const period = hasAny(query, ['हफ्ता', 'हफ्ते', 'week']) ? 'week' : hasAny(query, ['महीना', 'महीने', 'month']) ? 'month' : hasAny(query, ['साल', 'year']) ? 'year' : 'today'
      return { type: 'report', question: report.question, period, say: 'देख रहे हैं' }
    }
  }

  if (hasAny(query, ['स्टॉक', 'stock']) && hasAny(query, ['बताओ', 'बता दो', 'कितना', 'कितने', 'कितनी'])) {
    const match = matchProducts(productQueryFromTokens(tokens, classified, numbers, dims.indices, unitHit, new Set()), ctx.products, dims.dimsMm)
    if (match.confident) return { type: 'price', productId: match.confident.id, variantId: match.confident.variantId ?? null, say: '' }
  }

  if (customer.confident && hasAny(query, ['बाकी', 'बकाया', 'उधार', 'कितना पैसा', 'कितने पैसे', 'हिसाब', 'खाता', 'लेना', 'देना'])) {
    return { type: 'outstanding', customerId: customer.confident.id, say: `${customer.confident.name} का खाता खोल रहे हैं` }
  }

  for (const rule of NAV_RULES) {
    if (hasAny(query, rule.phrases)) return { type: 'navigate', href: rule.href, say: `${rule.label} खोल रहे हैं` }
  }
  return { type: 'unknown', say: 'समझ नहीं आया — माइक दबाकर फिर बोलिए' }
}
