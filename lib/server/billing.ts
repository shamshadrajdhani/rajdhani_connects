import { z } from 'zod'
import { computeInvoiceTotals, fromPaise, toPaise } from '@/lib/retail/money'
import { computeLine } from '@/lib/retail/units'
import { isPaymentMethod, isPricingUnit, PAYMENT_METHOD_LABELS, UNIT_LABELS, type PackSpec, type PaymentMethod, type PricingUnit } from '@/lib/retail/types'
import { writeAudit } from './audit'
import { execute, query, queryOne, withTransaction, type Conn } from './db'
import { getRetailSettings, istToday } from './retail-settings'

type Admin = { adminId: number; role: string }

export type BillingResult<T> = ({ ok: true } & T) | { ok: false; error: string }

const pricingUnitOf = (value: unknown): PricingUnit => (isPricingUnit(value) ? value : 'piece')

const unitSchema = z.string().refine(isPricingUnit, 'यूनिट ठीक नहीं')

export const invoiceInputSchema = z.object({
  idempotencyKey: z.string().trim().min(8, 'बिल की पहचान नहीं मिली').max(80),
  customerId: z.preprocess((v) => (v === '' || v == null || v === 0 || v === '0' ? null : Number(v)), z.number().int().positive().nullable()),
  customerName: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(120).nullable()),
  customerMobile: z.preprocess((v) => (v === '' || v == null ? null : String(v).replace(/\D/g, '').slice(0, 15)), z.string().nullable()),
  items: z.array(
    z.object({
      productId: z.coerce.number().int().positive(),
      variantId: z.preprocess((v) => (v === '' || v == null || v === 0 || v === '0' ? null : Number(v)), z.number().int().positive().nullable()),
      quantity: z.coerce.number().positive('मात्रा 0 से ज़्यादा हो').max(10_000_000),
      unit: unitSchema,
    }),
  ).min(1, 'बिल में कम से कम एक सामान हो').max(120, 'बहुत ज़्यादा सामान एक बिल में'),
  discount: z.preprocess((v) => (v == null || v === '' ? null : v), z.object({ type: z.enum(['amount', 'percent']), value: z.coerce.number().min(0).max(100_000_000) }).nullable()),
  received: z.coerce.number().min(0).max(1_000_000_000).default(0),
  paymentMethod: z.string().optional(),
  notes: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(500).nullable()),
  source: z.enum(['billing', 'quotation', 'direct']).default('billing'),
  sourceProjectId: z.preprocess((v) => (v === '' || v == null || v === 0 ? null : Number(v)), z.number().int().positive().nullable()),
})
export type InvoiceInput = z.infer<typeof invoiceInputSchema>

interface LoadedItem {
  productId: number
  variantId: number | null
  productName: string
  brand: string | null
  categoryName: string | null
  sizeLabel: string | null
  pricingQty: number
  pricingUnit: PricingUnit
  quantity: number
  unit: PricingUnit
  rate: number
  purchaseRate: number
  pieces: number | null
  coverageSqft: number | null
  taxRatePct: number
  lineAmountPaise: number
  stockQtyOnHand: number
}

function sizeLabelOf(widthMm: number | null | undefined, heightMm: number | null | undefined, thicknessMm?: number | null) {
  const parts: string[] = []
  if (widthMm && heightMm) parts.push(`${widthMm}×${heightMm} mm`)
  if (thicknessMm) parts.push(`${thicknessMm} mm`)
  return parts.length ? parts.join(', ') : null
}

async function loadItemForBilling(conn: Conn, item: z.infer<typeof invoiceInputSchema>['items'][number], taxEnabled: boolean, defaultTaxRatePct: number): Promise<{ ok: true; line: LoadedItem } | { ok: false; error: string }> {
  type Row = Record<string, unknown>
  let row: Row | null
  if (item.variantId) {
    const rows = await query<Row>(
      `SELECT v.id AS variant_id, v.label AS variant_label, v.selling_price, v.purchase_price, v.pricing_unit, v.pieces_per_box, v.coverage_per_box, v.stock_qty, v.length_mm, v.width_mm, v.thickness_mm, v.status AS variant_status,
         p.id AS product_id, p.name, p.brand, p.tax_rate, p.status AS product_status, p.tile_width_mm, p.tile_height_mm,
         (SELECT name FROM product_categories c WHERE c.id = p.category_id) AS category_name
       FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND v.product_id = ? LIMIT 1 FOR UPDATE`,
      [item.variantId, item.productId],
      conn,
    )
    row = rows[0] ?? null
    if (!row) return { ok: false, error: 'प्रोडक्ट का वेरिएंट नहीं मिला' }
    if (row.variant_status !== 'active' || row.product_status !== 'active') return { ok: false, error: 'यह प्रोडक्ट अभी उपलब्ध नहीं है' }
  } else {
    const rows = await query<Row>(
      `SELECT NULL AS variant_id, NULL AS variant_label, p.selling_price, p.purchase_price, p.pricing_unit, p.pieces_per_box, p.coverage_per_box, p.stock_qty, p.tile_width_mm AS length_mm, p.tile_height_mm AS width_mm, p.thickness_mm,
         p.id AS product_id, p.name, p.brand, p.tax_rate, p.status AS product_status, p.tile_width_mm, p.tile_height_mm,
         (SELECT name FROM product_categories c WHERE c.id = p.category_id) AS category_name
       FROM products p WHERE p.id = ? LIMIT 1 FOR UPDATE`,
      [item.productId],
      conn,
    )
    row = rows[0] ?? null
    if (!row) return { ok: false, error: 'प्रोडक्ट नहीं मिला' }
    if (row.product_status !== 'active') return { ok: false, error: 'यह प्रोडक्ट अभी उपलब्ध नहीं है' }
  }

  const pricingUnit = pricingUnitOf(row.pricing_unit)
  const rate = Number(row.selling_price) || 0
  const spec: PackSpec = {
    pricingUnit,
    piecesPerBox: (row.pieces_per_box as number | null) ?? null,
    coveragePerBoxSqft: row.coverage_per_box == null ? null : Number(row.coverage_per_box),
    tileWidthMm: (row.length_mm as number | null) ?? null,
    tileHeightMm: (row.width_mm as number | null) ?? null,
  }
  const productName = row.variant_id ? `${String(row.name)} — ${String(row.variant_label)}` : String(row.name)
  const computed = computeLine(spec, rate, item.quantity, item.unit)
  if (!computed.ok) return { ok: false, error: `${productName}: ${computed.reason}` }
  if (rate <= 0) return { ok: false, error: `${productName}: पहले बिक्री भाव भरें` }

  const stockQtyOnHand = Number(row.stock_qty) || 0
  if (stockQtyOnHand + 1e-9 < computed.pricingQty) {
    return {
      ok: false,
      error: `स्टॉक कम है — ${productName} में ${Math.round(stockQtyOnHand * 1000) / 1000} ${UNIT_LABELS[pricingUnit].hi} है, ${Math.round(computed.pricingQty * 1000) / 1000} ${UNIT_LABELS[pricingUnit].hi} चाहिए`,
    }
  }

  const taxRatePct = taxEnabled ? Number(row.tax_rate) || defaultTaxRatePct || 0 : 0
  return {
    ok: true,
    line: {
      productId: item.productId,
      variantId: item.variantId,
      productName,
      brand: (row.brand as string | null) ?? null,
      categoryName: (row.category_name as string | null) ?? null,
      sizeLabel: sizeLabelOf(spec.tileWidthMm, spec.tileHeightMm, (row.thickness_mm as number | null) ?? null),
      pricingQty: computed.pricingQty,
      pricingUnit,
      quantity: item.quantity,
      unit: item.unit,
      rate,
      purchaseRate: Number(row.purchase_price) || 0,
      pieces: computed.pieces,
      coverageSqft: computed.coverageSqft,
      taxRatePct,
      lineAmountPaise: computed.amountPaise,
      stockQtyOnHand,
    },
  }
}

/**
 * Finalises a bill. Prices, packing and stock always come from the database inside one
 * transaction; the browser only sends product ids, quantities and units. The idempotency key makes
 * a double tap or retry return the original invoice instead of posting twice.
 */
export async function createInvoice(admin: Admin, rawInput: unknown): Promise<BillingResult<{ id: number; invoiceNumber: string; duplicate: boolean; totalPaise: number }>> {
  const parsed = invoiceInputSchema.safeParse(rawInput)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'बिल की जानकारी ठीक नहीं' }
  const input = parsed.data
  const method: PaymentMethod = isPaymentMethod(input.paymentMethod) ? input.paymentMethod : 'cash'

  try {
    return await withTransaction(async (conn) => {
      const existing = await queryOne<{ id: number; invoice_number: string; total_amount: string | number }>('SELECT id, invoice_number, total_amount FROM invoices WHERE idempotency_key = ? LIMIT 1', [input.idempotencyKey], conn)
      if (existing) return { ok: true as const, id: Number(existing.id), invoiceNumber: existing.invoice_number, duplicate: true, totalPaise: toPaise(existing.total_amount) }

      const settings = await getRetailSettings()
      const loaded: LoadedItem[] = []
      for (const item of input.items) {
        const result = await loadItemForBilling(conn, item, settings.taxEnabled, settings.defaultTaxRatePct)
        if (!result.ok) return { ok: false as const, error: result.error }
        loaded.push(result.line)
      }

      const totals = computeInvoiceTotals({
        lines: loaded.map((l) => ({ amountPaise: l.lineAmountPaise, taxRatePct: l.taxRatePct })),
        discount: input.discount,
        received: input.received,
        taxEnabled: settings.taxEnabled,
      })

      const today = istToday()
      const yy = today.slice(2, 4)
      const tempNumber = `TMP-${input.idempotencyKey}`.slice(0, 40)
      const inserted = await execute(
        `INSERT INTO invoices (invoice_number, customer_id, customer_name, customer_mobile, status, subtotal, discount_type, discount_value, discount_amount, tax_amount, total_amount, received_amount, balance_amount, payment_status, payment_method, notes, source, source_project_id, idempotency_key, created_by_admin_id, finalized_at)
         VALUES (?, ?, ?, ?, 'final', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
        [
          tempNumber,
          input.customerId,
          input.customerName,
          input.customerMobile,
          fromPaise(totals.subtotalPaise),
          input.discount?.type ?? null,
          input.discount?.value ?? 0,
          fromPaise(totals.discountPaise),
          fromPaise(totals.taxPaise),
          fromPaise(totals.totalPaise),
          fromPaise(totals.receivedPaise),
          fromPaise(totals.balancePaise),
          totals.paymentStatus,
          method,
          input.notes,
          input.source,
          input.sourceProjectId,
          input.idempotencyKey,
          admin.adminId,
        ],
        conn,
      )
      const invoiceId = Number(inserted.insertId)
      const invoiceNumber = `RC-${yy}-${String(invoiceId).padStart(5, '0')}`
      await execute('UPDATE invoices SET invoice_number = ? WHERE id = ?', [invoiceNumber, invoiceId], conn)

      for (const line of loaded) {
        await execute(
          `INSERT INTO invoice_items (invoice_id, product_id, variant_id, product_name, brand, category_name, size_label, quantity, unit, pricing_qty, pricing_unit, rate, cost_rate, pieces, coverage_sqft, tax_rate, line_amount, stock_qty, stock_unit)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceId,
            line.productId,
            line.variantId,
            line.productName,
            line.brand,
            line.categoryName,
            line.sizeLabel,
            line.quantity,
            line.unit,
            line.pricingQty,
            line.pricingUnit,
            line.rate,
            line.purchaseRate,
            line.pieces,
            line.coverageSqft,
            line.taxRatePct,
            fromPaise(line.lineAmountPaise),
            line.pricingQty,
            line.pricingUnit,
          ],
          conn,
        )

        // Conditional update: the row only changes when enough stock is still there, so two
        // bills at the same moment can never take stock below zero.
        const stockUpdate = line.variantId
          ? await execute('UPDATE product_variants SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?', [line.pricingQty, line.variantId, line.pricingQty], conn)
          : await execute('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?', [line.pricingQty, line.productId, line.pricingQty], conn)
        if (stockUpdate.affectedRows !== 1) throw new StockRaceError(line.productName, line.pricingUnit)

        await execute(
          "INSERT INTO inventory_movements (product_id, variant_id, movement_type, quantity, unit, reference_type, reference_id, note, created_by_admin_id) VALUES (?, ?, 'sale_out', ?, ?, 'invoice', ?, ?, ?)",
          [line.productId, line.variantId, line.pricingQty, line.pricingUnit, invoiceId, `बिक्री — ${invoiceNumber}`, admin.adminId],
          conn,
        )
      }

      if (totals.receivedPaise > 0) {
        await execute(
          'INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [invoiceId, input.customerId, fromPaise(totals.receivedPaise), method, `बिल के समय जमा — ${invoiceNumber}`, today, admin.adminId],
          conn,
        )
      }

      await writeAudit(
        { actorType: 'admin', actorId: admin.adminId, action: 'invoice.finalize', entityType: 'invoice', entityId: invoiceId, summary: `Invoice ${invoiceNumber} ₹${fromPaise(totals.totalPaise)}`, metadata: { items: loaded.length, received: fromPaise(totals.receivedPaise) } },
        conn,
      )
      return { ok: true as const, id: invoiceId, invoiceNumber, duplicate: false, totalPaise: totals.totalPaise }
    })
  } catch (error) {
    if (error instanceof StockRaceError) return { ok: false, error: `स्टॉक एक साथ बिक गया — ${error.productName} का स्टॉक जांचें` }
    console.error('createInvoice failed', error)
    return { ok: false, error: 'बिल नहीं बन सका — फिर कोशिश करें' }
  }
}

class StockRaceError extends Error {
  productName: string
  pricingUnit: PricingUnit
  constructor(productName: string, pricingUnit: PricingUnit) {
    super('stock changed')
    this.productName = productName
    this.pricingUnit = pricingUnit
  }
}

/**
 * Cancels a final invoice: stock goes back once, the cash received is posted back as a negative
 * payment so daily cash totals stay true, and the invoice stays visible in history as cancelled.
 */
export async function cancelInvoice(admin: Admin, invoiceId: number, reason: string): Promise<BillingResult<{ invoiceNumber: string }>> {
  const cleanReason = reason.trim().slice(0, 255)
  if (cleanReason.length < 2) return { ok: false, error: 'बिल रद्द करने की वजह लिखें' }
  try {
    return await withTransaction(async (conn) => {
      const invoice = await queryOne<{ id: number; invoice_number: string; status: string; received_amount: string | number; customer_id: number | null }>('SELECT id, invoice_number, status, received_amount, customer_id FROM invoices WHERE id = ? LIMIT 1 FOR UPDATE', [invoiceId], conn)
      if (!invoice) return { ok: false as const, error: 'बिल नहीं मिला' }
      if (invoice.status === 'cancelled') return { ok: false as const, error: 'यह बिल पहले ही रद्द है' }

      const items = await query<{ product_id: number | null; variant_id: number | null; product_name: string; stock_qty: string | number; stock_unit: string }>(
        'SELECT product_id, variant_id, product_name, stock_qty, stock_unit FROM invoice_items WHERE invoice_id = ?',
        [invoiceId],
        conn,
      )
      for (const item of items) {
        const qty = Number(item.stock_qty) || 0
        if (!item.product_id || qty <= 0) continue
        if (item.variant_id) await execute('UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?', [qty, item.variant_id], conn)
        else await execute('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?', [qty, item.product_id], conn)
        await execute(
          "INSERT INTO inventory_movements (product_id, variant_id, movement_type, quantity, unit, reference_type, reference_id, note, created_by_admin_id) VALUES (?, ?, 'cancellation_return', ?, ?, 'invoice_cancel', ?, ?, ?)",
          [item.product_id, item.variant_id, qty, item.stock_unit, invoiceId, `बिल रद्द — ${invoice.invoice_number}`, admin.adminId],
          conn,
        )
      }

      const received = toPaise(invoice.received_amount)
      if (received > 0) {
        await execute(
          'INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [invoiceId, invoice.customer_id, -fromPaise(received), 'other', `बिल रद्द — वापसी (${invoice.invoice_number})`, istToday(), admin.adminId],
          conn,
        )
      }
      await execute("UPDATE invoices SET status = 'cancelled', balance_amount = 0, cancelled_at = UTC_TIMESTAMP(), cancel_reason = ? WHERE id = ?", [cleanReason, invoiceId], conn)
      await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'invoice.cancel', entityType: 'invoice', entityId: invoiceId, summary: `Invoice ${invoice.invoice_number} cancelled: ${cleanReason}` }, conn)
      return { ok: true as const, invoiceNumber: invoice.invoice_number }
    })
  } catch (error) {
    console.error('cancelInvoice failed', error)
    return { ok: false, error: 'बिल रद्द नहीं हो सका — फिर कोशिश करें' }
  }
}

export interface InvoiceListItem {
  id: number
  invoiceNumber: string
  customerId: number | null
  customerName: string | null
  customerMobile: string | null
  status: 'final' | 'cancelled'
  totalAmount: number
  receivedAmount: number
  balanceAmount: number
  paymentStatus: 'paid' | 'partial' | 'credit'
  itemCount: number
  createdAt: string
}

export async function listInvoices(options: { search?: string; status?: string; customerId?: number; limit?: number; fromUtc?: string; toUtc?: string } = {}): Promise<InvoiceListItem[]> {
  const where: string[] = []
  const params: unknown[] = []
  if (options.search?.trim()) {
    const term = `%${options.search.trim()}%`
    where.push('(i.invoice_number LIKE ? OR i.customer_name LIKE ? OR i.customer_mobile LIKE ?)')
    params.push(term, term, term)
  }
  if (options.status === 'final' || options.status === 'cancelled') {
    where.push('i.status = ?')
    params.push(options.status)
  }
  if (options.customerId) {
    where.push('i.customer_id = ?')
    params.push(options.customerId)
  }
  if (options.fromUtc) {
    where.push('i.created_at >= ?')
    params.push(options.fromUtc)
  }
  if (options.toUtc) {
    where.push('i.created_at < ?')
    params.push(options.toUtc)
  }
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 300)
  const rows = await query<Record<string, unknown>>(
    `SELECT i.id, i.invoice_number, i.customer_id, i.customer_name, i.customer_mobile, i.status, i.total_amount, i.received_amount, i.balance_amount, i.payment_status, i.created_at,
       (SELECT COUNT(*) FROM invoice_items it WHERE it.invoice_id = i.id) AS item_count
     FROM invoices i ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY i.id DESC LIMIT ${limit}`,
    params,
  )
  return rows.map((r) => ({
    id: Number(r.id),
    invoiceNumber: String(r.invoice_number),
    customerId: r.customer_id == null ? null : Number(r.customer_id),
    customerName: (r.customer_name as string | null) ?? null,
    customerMobile: (r.customer_mobile as string | null) ?? null,
    status: r.status === 'cancelled' ? 'cancelled' : 'final',
    totalAmount: Number(r.total_amount) || 0,
    receivedAmount: Number(r.received_amount) || 0,
    balanceAmount: Number(r.balance_amount) || 0,
    paymentStatus: r.payment_status === 'paid' ? 'paid' : r.payment_status === 'partial' ? 'partial' : 'credit',
    itemCount: Number(r.item_count) || 0,
    createdAt: String(r.created_at),
  }))
}

export interface InvoiceItemRow {
  id: number
  productId: number | null
  variantId: number | null
  productName: string
  brand: string | null
  categoryName: string | null
  sizeLabel: string | null
  quantity: number
  unit: string
  pricingQty: number
  pricingUnit: string
  rate: number
  costRate: number | null
  pieces: number | null
  coverageSqft: number | null
  taxRate: number
  lineAmount: number
}

export interface InvoiceDetail extends InvoiceListItem {
  subtotal: number
  discountType: 'amount' | 'percent' | null
  discountValue: number
  discountAmount: number
  taxAmount: number
  paymentMethod: string | null
  notes: string | null
  cancelReason: string | null
  cancelledAt: string | null
  source: string
  sourceProjectId: number | null
  items: InvoiceItemRow[]
  payments: { id: number; amount: number; method: string; note: string | null; paidOn: string }[]
}

export async function getInvoice(id: number): Promise<InvoiceDetail | null> {
  const rows = await query<Record<string, unknown>>('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id])
  const r = rows[0]
  if (!r) return null
  const items = await query<Record<string, unknown>>('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id', [id])
  const payments = await query<Record<string, unknown>>('SELECT id, amount, method, note, paid_on FROM invoice_payments WHERE invoice_id = ? ORDER BY id', [id])
  return {
    id: Number(r.id),
    invoiceNumber: String(r.invoice_number),
    customerId: r.customer_id == null ? null : Number(r.customer_id),
    customerName: (r.customer_name as string | null) ?? null,
    customerMobile: (r.customer_mobile as string | null) ?? null,
    status: r.status === 'cancelled' ? 'cancelled' : 'final',
    totalAmount: Number(r.total_amount) || 0,
    receivedAmount: Number(r.received_amount) || 0,
    balanceAmount: Number(r.balance_amount) || 0,
    paymentStatus: r.payment_status === 'paid' ? 'paid' : r.payment_status === 'partial' ? 'partial' : 'credit',
    itemCount: items.length,
    createdAt: String(r.created_at),
    subtotal: Number(r.subtotal) || 0,
    discountType: (r.discount_type as 'amount' | 'percent' | null) ?? null,
    discountValue: Number(r.discount_value) || 0,
    discountAmount: Number(r.discount_amount) || 0,
    taxAmount: Number(r.tax_amount) || 0,
    paymentMethod: (r.payment_method as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    cancelReason: (r.cancel_reason as string | null) ?? null,
    cancelledAt: (r.cancelled_at as string | null) ?? null,
    source: String(r.source),
    sourceProjectId: r.source_project_id == null ? null : Number(r.source_project_id),
    items: items.map((it) => ({
      id: Number(it.id),
      productId: it.product_id == null ? null : Number(it.product_id),
      variantId: it.variant_id == null ? null : Number(it.variant_id),
      productName: String(it.product_name),
      brand: (it.brand as string | null) ?? null,
      categoryName: (it.category_name as string | null) ?? null,
      sizeLabel: (it.size_label as string | null) ?? null,
      quantity: Number(it.quantity) || 0,
      unit: String(it.unit),
      pricingQty: Number(it.pricing_qty) || 0,
      pricingUnit: String(it.pricing_unit),
      rate: Number(it.rate) || 0,
      costRate: it.cost_rate == null ? null : Number(it.cost_rate),
      pieces: it.pieces == null ? null : Number(it.pieces),
      coverageSqft: it.coverage_sqft == null ? null : Number(it.coverage_sqft),
      taxRate: Number(it.tax_rate) || 0,
      lineAmount: Number(it.line_amount) || 0,
    })),
    payments: payments.map((p) => ({
      id: Number(p.id),
      amount: Number(p.amount) || 0,
      method: String(p.method),
      note: (p.note as string | null) ?? null,
      paidOn: String(p.paid_on),
    })),
  }
}

export const paymentMethodLabel = (method: string | null | undefined) => (isPaymentMethod(method) ? PAYMENT_METHOD_LABELS[method] : method ?? '')
