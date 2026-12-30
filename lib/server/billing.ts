import { z } from 'zod'
import { computeInvoiceTotals, fromPaise, roundQuantity, toPaise } from '@/lib/retail/money'
import { computeLine, isAreaMaterial, feetFromMm } from '@/lib/retail/units'
import { isPaymentMethod, isPricingUnit, PAYMENT_METHOD_LABELS, UNIT_LABELS, type PackSpec, type PaymentMethod, type PricingUnit } from '@/lib/retail/types'
import { consumeLotForSale, LotStockError, recordReturnedLoss } from './retail-lots'
import { lockQuotationForInvoice, markQuotationConverted } from './quotation-revisions'
import { writeAudit } from './audit'
import { execute, isDuplicateKeyError, query, queryOne, withTransaction, type Conn } from './db'
import { getRetailSettings, istToday } from './retail-settings'

type Admin = { adminId: number; role: string }

export type BillingResult<T> = ({ ok: true } & T) | { ok: false; error: string }

const pricingUnitOf = (value: unknown): PricingUnit => (isPricingUnit(value) ? value : 'piece')

const unitSchema = z.string().refine(isPricingUnit, 'यूनिट ठीक नहीं')
const tenderSchema = z.object({ method: z.enum(['cash', 'upi', 'card', 'bank', 'other']), amount: z.coerce.number().positive().max(1_000_000_000) })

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
      lotId:z.number().int().positive().nullish(),
    }),
  ).min(1, 'बिल में कम से कम एक सामान हो').max(120, 'बहुत ज़्यादा सामान एक बिल में'),
  discount: z.preprocess((v) => (v == null || v === '' ? null : v), z.object({ type: z.enum(['amount', 'percent']), value: z.coerce.number().min(0).max(100_000_000) }).nullable()),
  charges: z.object({loading:z.coerce.number().min(0).max(1_000_000).default(0),unloading:z.coerce.number().min(0).max(1_000_000).default(0),transport:z.coerce.number().min(0).max(1_000_000).default(0)}).optional(),
  received: z.coerce.number().min(0).max(1_000_000_000).default(0),
  paymentMethod: z.string().optional(),
  payments: z.array(tenderSchema).max(5).optional(),
  notes: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(500).nullable()),
  /** The total the admin approved on screen. The bill is refused if today's rates give another figure. */
  expectedTotalPaise: z.number().int().min(0).nullish(),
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
  areaRateSqft: number | null
  coverageSqft: number | null
  taxRatePct: number
  lineAmountPaise: number
  stockQtyOnHand: number
  lotId?:number|null
}

function sizeLabelOf(widthMm: number | null | undefined, heightMm: number | null | undefined, thicknessMm?: number | null) {
  const parts: string[] = []
  if (widthMm && heightMm) parts.push(`${feetFromMm(widthMm)}×${feetFromMm(heightMm)} ft`)
  if (thicknessMm) parts.push(`${feetFromMm(thicknessMm)} ft`)
  return parts.length ? parts.join(', ') : null
}

async function loadItemForBilling(conn: Conn, item: z.infer<typeof invoiceInputSchema>['items'][number], taxEnabled: boolean, defaultTaxRatePct: number): Promise<{ ok: true; line: LoadedItem } | { ok: false; error: string }> {
  type Row = Record<string, unknown>
  let row: Row | null
  if (item.variantId) {
    const rows = await query<Row>(
      `SELECT v.id AS variant_id, v.label AS variant_label, v.selling_price, v.purchase_price, v.pricing_unit, v.pieces_per_box, v.coverage_per_box, v.stock_qty, v.length_mm, v.width_mm, v.thickness_mm, v.status AS variant_status, v.area_rate_sqft, COALESCE(v.size_width_ft, IF(v.length_mm IS NULL,p.size_width_ft,NULL)) AS size_width_ft, COALESCE(v.size_height_ft, IF(v.width_mm IS NULL,p.size_height_ft,NULL)) AS size_height_ft,
         p.id AS product_id, p.name, p.brand, p.material, p.hindi_name, p.tax_rate, p.status AS product_status, p.tile_width_mm, p.tile_height_mm,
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
      `SELECT NULL AS variant_id, NULL AS variant_label, p.selling_price, p.purchase_price, p.pricing_unit, p.pieces_per_box, p.coverage_per_box, p.stock_qty, p.tile_width_mm AS length_mm, p.tile_height_mm AS width_mm, p.thickness_mm, p.area_rate_sqft, p.size_width_ft, p.size_height_ft,
         p.id AS product_id, p.name, p.brand, p.material, p.hindi_name, p.tax_rate, p.status AS product_status, p.tile_width_mm, p.tile_height_mm,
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
    sizeWidthFt: row.size_width_ft == null ? null : Number(row.size_width_ft),
    sizeHeightFt: row.size_height_ft == null ? null : Number(row.size_height_ft),
    areaRateSqft: row.area_rate_sqft == null ? null : Number(row.area_rate_sqft),
    areaBilling: !['kg','bag','rft','rm'].includes(pricingUnit) && isAreaMaterial(row.category_name, row.name, row.material,row.hindi_name),
    tileWidthMm: (row.length_mm as number | null) ?? (row.tile_width_mm as number | null) ?? null,
    tileHeightMm: (row.width_mm as number | null) ?? (row.tile_height_mm as number | null) ?? null,
  }
  const productName = row.variant_id ? `${String(row.name)} — ${String(row.variant_label)}` : String(row.name)
  const computed = computeLine(spec, rate, item.quantity, item.unit)
  if (!computed.ok) return { ok: false, error: `${productName}: ${computed.reason}` }
  if ((computed.areaRate ?? rate) <= 0) return { ok: false, error: `${productName}: पहले बिक्री भाव भरें` }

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
      sizeLabel: spec.sizeWidthFt && spec.sizeHeightFt ? `${spec.sizeWidthFt}×${spec.sizeHeightFt} ft` : sizeLabelOf(spec.tileWidthMm, spec.tileHeightMm, (row.thickness_mm as number | null) ?? null),
      pricingQty: computed.pricingQty,
      pricingUnit,
      quantity: item.quantity,
      unit: item.unit,
      rate,
      purchaseRate: Number(row.purchase_price) || 0,
      pieces: computed.pieces,
      coverageSqft: computed.coverageSqft,
       areaRateSqft: computed.areaRate,
      taxRatePct,
      lineAmountPaise: computed.amountPaise,
      stockQtyOnHand,
      lotId:item.lotId??null,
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
  const tenderPaise = input.payments?.reduce((sum, payment) => sum + toPaise(payment.amount), 0)
  if (tenderPaise !== undefined && (tenderPaise !== toPaise(input.received) || new Set(input.payments!.map((p) => p.method)).size !== input.payments!.length)) return { ok: false, error: 'भुगतान की रकम या तरीके सही करें' }
  // Read before the transaction: asking the pool for a second connection while holding one can
  // exhaust the pool and freeze every request, including the contractor app's.
  const settings = await getRetailSettings()

  try {
    return await retryDeadlock(() => withTransaction(async (conn) => {
      const quote = input.source === 'quotation' ? await lockQuotationForInvoice(input, conn) : null
      if (quote && !quote.ok) return quote
      if (quote?.ok && quote.existing) return {ok:true as const,...quote.existing,duplicate:true}
      const existing = await queryOne<{ id: number; invoice_number: string; total_amount: string | number }>('SELECT id, invoice_number, total_amount FROM invoices WHERE idempotency_key = ? LIMIT 1', [input.idempotencyKey], conn)
      if (existing) {
        if(quote?.ok){
          if(!await queryOne("SELECT id FROM invoices WHERE id=? AND source='quotation' AND source_project_id=? AND status='final'",[existing.id,input.sourceProjectId],conn))return {ok:false as const,error:'पुराना बिल मेल नहीं खाता'}
          await markQuotationConverted(admin,input.sourceProjectId!,Number(existing.id),existing.invoice_number,conn)
        }
        return { ok: true as const, id: Number(existing.id), invoiceNumber: existing.invoice_number, duplicate: true, totalPaise: toPaise(existing.total_amount) }
      }

      if (input.customerId) {
        const customer = await queryOne<{ name: string; mobile: string | null }>('SELECT name, mobile FROM customers WHERE id = ?', [input.customerId], conn)
        if (!customer) return { ok: false as const, error: 'ग्राहक नहीं मिला' }
        input.customerName = customer.name
        input.customerMobile = customer.mobile
      }

      // Rows are locked in one fixed order so two bills with the same goods cannot block each other,
      // then put back in the order the admin added them.
      const loaded: LoadedItem[] = new Array(input.items.length)
      const lockOrder = input.items.map((item, index) => ({ item, index })).sort((a, b) => a.item.productId - b.item.productId || (a.item.variantId ?? 0) - (b.item.variantId ?? 0))
      for (const { item, index } of lockOrder) {
        const result = await loadItemForBilling(conn, item, settings.taxEnabled, settings.defaultTaxRatePct)
        if (!result.ok) return { ok: false as const, error: result.error }
        loaded[index] = result.line
      }

      const totals = computeInvoiceTotals({
        lines: loaded.map((l) => ({ amountPaise: l.lineAmountPaise, taxRatePct: l.taxRatePct })),
        discount: input.discount,
        received: input.received,
        taxEnabled: settings.taxEnabled,
         charges: input.charges,
      })
      if (input.expectedTotalPaise != null && input.expectedTotalPaise !== totals.totalPaise) {
        return { ok: false as const, error: `भाव बदल गया है — अब कुल ₹${fromPaise(totals.totalPaise).toLocaleString('en-IN')} है। पेज फिर से खोलकर जांचें` }
      }
      if (toPaise(input.received) > totals.totalPaise) return { ok: false as const, error: 'जमा राशि बिल से अधिक है' }
      if (totals.balancePaise > 0 && !input.customerId) return { ok: false as const, error: 'उधार के लिए ग्राहक चुनें — या पूरा पैसा जमा करें' }

      const today = istToday()
      const yy = today.slice(2, 4)
      const tempNumber = `TMP-${input.idempotencyKey}`.slice(0, 40)
      const inserted = await execute(
        `INSERT INTO invoices (invoice_number, customer_id, customer_name, customer_mobile, status, subtotal, discount_type, discount_value, discount_amount, tax_amount, total_amount, received_amount, balance_amount, payment_status, payment_method, notes, source, source_project_id, idempotency_key, created_by_admin_id, loading_charge, unloading_charge, transport_charge, finalized_at)
         VALUES (?, ?, ?, ?, 'final', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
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
          input.payments && input.payments.length > 1 ? 'mixed' : input.payments?.[0]?.method ?? method,
          input.notes,
          input.source,
          input.sourceProjectId,
          input.idempotencyKey,
          admin.adminId,
          input.charges?.loading ?? 0, input.charges?.unloading ?? 0, input.charges?.transport ?? 0,
        ],
        conn,
      )
      const invoiceId = Number(inserted.insertId)
      const invoiceNumber = `RC-${yy}-${String(invoiceId).padStart(5, '0')}`
      await execute('UPDATE invoices SET invoice_number = ? WHERE id = ?', [invoiceNumber, invoiceId], conn)

      for (const line of loaded) {
        const lineInsert=await execute(
          `INSERT INTO invoice_items (invoice_id, product_id, variant_id, product_name, brand, category_name, size_label, quantity, unit, pricing_qty, pricing_unit, rate, cost_rate, pieces, coverage_sqft, tax_rate, line_amount, stock_qty, stock_unit, area_rate_sqft)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
            line.areaRateSqft,
          ],
          conn,
        )

        // Conditional update: the row only changes when enough stock is still there, so two
        // bills at the same moment can never take stock below zero.
        const lotLabel=await consumeLotForSale(conn,admin,line.productId,line.variantId,line.pricingQty,Number(lineInsert.insertId),line.lotId)
        const stockUpdate = line.variantId
          ? await execute('UPDATE product_variants SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?', [line.pricingQty, line.variantId, line.pricingQty], conn)
          : await execute('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?', [line.pricingQty, line.productId, line.pricingQty], conn)
        if (stockUpdate.affectedRows !== 1) throw new StockRaceError(line.productName, line.pricingUnit)

        await execute(
          "INSERT INTO inventory_movements (product_id, variant_id, movement_type, quantity, unit, reference_type, reference_id, note, created_by_admin_id) VALUES (?, ?, 'sale_out', ?, ?, 'invoice', ?, ?, ?)",
          [line.productId, line.variantId, line.pricingQty, line.pricingUnit, invoiceId, (`बिक्री — ${invoiceNumber}`+(lotLabel?' · '+lotLabel:'')).slice(0,255), admin.adminId],
          conn,
        )
      }

      const tenders = input.payments ?? (totals.receivedPaise > 0 ? [{ method, amount: fromPaise(totals.receivedPaise) }] : [])
      for (const tender of tenders) {
        await execute(
          'INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [invoiceId, input.customerId, fromPaise(toPaise(tender.amount)), tender.method, `बिल के समय जमा — ${invoiceNumber}`, today, admin.adminId],
          conn,
        )
      }

      await writeAudit(
        { actorType: 'admin', actorId: admin.adminId, action: 'invoice.finalize', entityType: 'invoice', entityId: invoiceId, summary: `Invoice ${invoiceNumber} ₹${fromPaise(totals.totalPaise)}`, metadata: { items: loaded.length, received: fromPaise(totals.receivedPaise) } },
        conn,
      )
      await execute('DELETE FROM bill_drafts WHERE draft_key = ?', [input.idempotencyKey], conn)
      if(quote?.ok)await markQuotationConverted(admin,input.sourceProjectId!,invoiceId,invoiceNumber,conn)
      return { ok: true as const, id: invoiceId, invoiceNumber, duplicate: false, totalPaise: totals.totalPaise }
    }))
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      // A second tap arrived while the first was still saving: hand back the bill it made.
      const existing = await queryOne<{ id: number; invoice_number: string; total_amount: string | number }>('SELECT id, invoice_number, total_amount FROM invoices WHERE idempotency_key = ? LIMIT 1', [input.idempotencyKey])
      if (existing) return { ok: true, id: Number(existing.id), invoiceNumber: existing.invoice_number, duplicate: true, totalPaise: toPaise(existing.total_amount) }
    }
    if(error instanceof LotStockError)return {ok:false,error:error.message}
    if (error instanceof StockRaceError) return { ok: false, error: `स्टॉक एक साथ बिक गया — ${error.productName} का स्टॉक जांचें` }
    console.error('createInvoice failed', error)
    return { ok: false, error: 'बिल नहीं बन सका — फिर कोशिश करें' }
  }
}

/** Whole transactions are safe to repeat: nothing was committed when MySQL picked one as the deadlock victim. */
export async function retryDeadlock<T>(run: () => Promise<T>, attempts = 4): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run()
    } catch (error) {
      if ((error as { code?: string }).code !== 'ER_LOCK_DEADLOCK' || attempt >= attempts) throw error
      await new Promise((resolve) => setTimeout(resolve, 20 * attempt + Math.random() * 30))
    }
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

      // Goods already taken back through a return are not added to stock a second time.
      const items = await query<{ product_id: number | null; variant_id: number | null; product_name: string; stock_qty: string | number; stock_unit: string }>(
        `SELECT product_id, variant_id, product_name, stock_unit,
           stock_qty - COALESCE((SELECT SUM(ri.pricing_qty) FROM invoice_return_items ri WHERE ri.invoice_item_id = invoice_items.id), 0) AS stock_qty
         FROM invoice_items WHERE invoice_id = ? ORDER BY product_id, variant_id`,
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

      // Reverse money in the same method it came in, so the cash and UPI totals both stay true.
      const paid = await query<{ method: string; amount: string | number }>('SELECT method, SUM(amount) AS amount FROM invoice_payments WHERE invoice_id = ? GROUP BY method', [invoiceId], conn)
      for (const row of paid) {
        const amount = toPaise(row.amount)
        if (amount === 0) continue
        await execute(
          'INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [invoiceId, invoice.customer_id, -fromPaise(amount), row.method, `बिल रद्द — वापसी (${invoice.invoice_number})`, istToday(), admin.adminId],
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

export const returnInputSchema = z.object({
  invoiceId: z.coerce.number().int().positive(),
  idempotencyKey: z.string().trim().min(8).max(80),
  items: z.array(z.object({ itemId: z.coerce.number().int().positive(), quantity: z.coerce.number().positive('मात्रा 0 से ज़्यादा हो'), damaged:z.boolean().default(false) })).min(1, 'वापस आया सामान चुनें').max(120),
  reason: z.string().trim().min(2, 'वापसी की वजह चुनें').max(255),
  refundMethod: z.string().optional(),
})

/**
 * Takes goods back against a bill and issues a credit note. The value returned follows the bill's own
 * discount and tax. It first clears what the customer still owes; only the rest is refunded.
 * Quantities are in the item's pricing unit.
 */
export async function returnInvoiceItems(admin: Admin, rawInput: unknown): Promise<BillingResult<{ id: number; creditNoteNumber: string; totalPaise: number; creditPaise: number; refundPaise: number; duplicate: boolean }>> {
  const parsed = returnInputSchema.safeParse(rawInput)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'वापसी की जानकारी ठीक नहीं' }
  const input = parsed.data
  const method: PaymentMethod = isPaymentMethod(input.refundMethod) ? input.refundMethod : 'cash'
  if (new Set(input.items.map((i) => i.itemId)).size !== input.items.length) return { ok: false, error: 'एक सामान दो बार चुना गया है' }
  try {
    return await retryDeadlock(() => withTransaction(async (conn) => {
      const invoice = await queryOne<Record<string, unknown>>('SELECT * FROM invoices WHERE id = ? FOR UPDATE', [input.invoiceId], conn)
      if (!invoice) return { ok: false as const, error: 'बिल नहीं मिला' }
      const existing = await queryOne<Record<string, unknown>>('SELECT * FROM invoice_returns WHERE idempotency_key = ?', [input.idempotencyKey], conn)
      if (existing) return { ok: true as const, id: Number(existing.id), creditNoteNumber: String(existing.credit_note_number), totalPaise: toPaise(existing.total_amount as string), creditPaise: toPaise(existing.credit_amount as string), refundPaise: toPaise(existing.refund_amount as string), duplicate: true }
      if (invoice.status !== 'final') return { ok: false as const, error: 'रद्द बिल पर वापसी नहीं हो सकती' }

      const items = await query<Record<string, unknown>>(
        `SELECT it.*, COALESCE((SELECT SUM(ri.pricing_qty) FROM invoice_return_items ri WHERE ri.invoice_item_id = it.id), 0) AS returned_qty
         FROM invoice_items it WHERE it.invoice_id = ? ORDER BY it.product_id, it.variant_id, it.id`,
        [input.invoiceId],
        conn,
      )
      const wanted = new Map(input.items.map((i) => [i.itemId, roundQuantity(i.quantity)]))
      for (const id of wanted.keys()) if (!items.some((it) => Number(it.id) === id)) return { ok: false as const, error: 'यह सामान इस बिल में नहीं है' }

      const subtotal = toPaise(invoice.subtotal as string)
      const discount = toPaise(invoice.discount_amount as string)
      const alreadyReturned = toPaise(invoice.returned_amount as string)
      const lines: { item: Record<string, unknown>; qty: number; amount: number }[] = []
      let everythingBack = true
      for (const item of items) {
        const sold = Number(item.pricing_qty)
        const left = roundQuantity(sold - Number(item.returned_qty))
        const qty = wanted.get(Number(item.id)) ?? 0
        if (qty > left + 1e-9) return { ok: false as const, error: `${String(item.product_name)}: सिर्फ ${left} वापस हो सकता है` }
        if (left - qty > 1e-9) everythingBack = false
        if (qty <= 0) continue
        const gross = (toPaise(item.line_amount as string) * qty) / sold
        const net = subtotal > 0 ? (gross * (subtotal - discount)) / subtotal : 0
        lines.push({ item, qty, amount: Math.round(net * (1 + (Number(item.tax_rate) || 0) / 100)) })
      }
      const remainingValue = Math.max(0, toPaise(invoice.total_amount as string) - toPaise(invoice.loading_charge as string) - toPaise(invoice.unloading_charge as string) - toPaise(invoice.transport_charge as string) - alreadyReturned)
      let total = Math.min(remainingValue, lines.reduce((sum, l) => sum + l.amount, 0))
      if (everythingBack && lines.length > 0) {
        // The last return takes the exact remainder, so rounding never leaves a stray paisa.
        lines[lines.length - 1].amount += remainingValue - lines.reduce((sum, l) => sum + l.amount, 0)
        total = remainingValue
      }

      const balance = toPaise(invoice.balance_amount as string)
      const credit = Math.min(balance, total)
      const refund = total - credit
      // Credit unused advance back to the customer's account first; only real tender is paid out.
      const advanced = await queryOne<{ amount: string | number }>("SELECT COALESCE(SUM(amount),0) AS amount FROM invoice_payments WHERE invoice_id = ? AND method = 'advance'", [input.invoiceId], conn)
      const advanceRefund = Math.min(refund, Math.max(0, toPaise(advanced?.amount ?? 0)))
      const cashRefund = refund - advanceRefund
      const refundMethod = advanceRefund > 0 ? (cashRefund > 0 ? 'mixed' : 'advance') : method
      const inserted = await execute(
        'INSERT INTO invoice_returns (credit_note_number, invoice_id, total_amount, credit_amount, refund_amount, refund_method, reason, idempotency_key, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [`TMP-${input.idempotencyKey}`.slice(0, 40), input.invoiceId, fromPaise(total), fromPaise(credit), fromPaise(refund), refund > 0 ? refundMethod : null, input.reason, input.idempotencyKey, admin.adminId],
        conn,
      )
      const returnId = Number(inserted.insertId)
      const creditNoteNumber = `CN-${istToday().slice(2, 4)}-${String(returnId).padStart(5, '0')}`
      await execute('UPDATE invoice_returns SET credit_note_number = ? WHERE id = ?', [creditNoteNumber, returnId], conn)
      for (const { item, qty, amount } of lines) {
        await execute('INSERT INTO invoice_return_items (return_id, invoice_item_id, pricing_qty, amount) VALUES (?, ?, ?, ?)', [returnId, Number(item.id), qty, fromPaise(amount)], conn)
        if (!item.product_id) continue
        if(input.items.find(x=>x.itemId===Number(item.id))?.damaged){await recordReturnedLoss(conn,admin,{productId:Number(item.product_id),variantId:item.variant_id==null?null:Number(item.variant_id),itemId:Number(item.id),returnId,quantity:qty,unit:String(item.stock_unit),costRate:Number(item.cost_rate)||0,note:input.reason});continue}
        if (item.variant_id) await execute('UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?', [qty, item.variant_id], conn)
        else await execute('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?', [qty, item.product_id], conn)
        await execute(
          "INSERT INTO inventory_movements (product_id, variant_id, movement_type, quantity, unit, reference_type, reference_id, note, created_by_admin_id) VALUES (?, ?, 'sale_return', ?, ?, 'invoice_return', ?, ?, ?)",
          [item.product_id, item.variant_id ?? null, qty, item.stock_unit, returnId, `वापसी — ${creditNoteNumber}`, admin.adminId],
          conn,
        )
      }
      if (advanceRefund > 0) {
        await execute('INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [input.invoiceId, invoice.customer_id ?? null, -fromPaise(advanceRefund), 'advance', `अग्रिम वापस — ${creditNoteNumber}`, istToday(), admin.adminId], conn)
      }
      if (cashRefund > 0) {
        await execute(
          'INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [input.invoiceId, invoice.customer_id ?? null, -fromPaise(cashRefund), method, `सामान वापसी — ${creditNoteNumber}`, istToday(), admin.adminId],
          conn,
        )
      }
      const newBalance = balance - credit
      await execute(
        'UPDATE invoices SET returned_amount = returned_amount + ?, balance_amount = ?, received_amount = received_amount - ?, payment_status = ? WHERE id = ?',
        [fromPaise(total), fromPaise(newBalance), fromPaise(refund), newBalance <= 0 ? 'paid' : toPaise(invoice.received_amount as string) > 0 ? 'partial' : 'credit', input.invoiceId],
        conn,
      )
      await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'invoice.return', entityType: 'invoice', entityId: input.invoiceId, summary: `Credit note ${creditNoteNumber} ₹${fromPaise(total)} against ${String(invoice.invoice_number)}: ${input.reason}` }, conn)
      return { ok: true as const, id: returnId, creditNoteNumber, totalPaise: total, creditPaise: credit, refundPaise: refund, duplicate: false }
    }))
  } catch (error) {
    console.error('returnInvoiceItems failed', error)
    return { ok: false, error: 'वापसी दर्ज नहीं हो सकी — फिर कोशिश करें' }
  }
}

// ---------------------------------------------------------------------------
// Drafts: an unfinished bill. Never touches stock, money or bill numbers.
// ---------------------------------------------------------------------------

export const draftInputSchema = z.object({
  draftKey: z.string().trim().min(8).max(80),
  customerId: z.number().int().positive().nullable().default(null),
  items: z.array(z.object({ productId: z.number().int().positive(), variantId: z.number().int().positive().nullable(), quantity: z.number().positive().max(10_000_000), unit: unitSchema })).min(1, 'पहले सामान जोड़ें').max(120),
  discount: z.object({ type: z.enum(['amount', 'percent']), value: z.number().min(0) }).nullable().default(null),
  charges: z.object({loading:z.number().min(0).max(1000000),unloading:z.number().min(0).max(1000000),transport:z.number().min(0).max(1000000)}).optional(),
  received: z.number().min(0).default(0),
  paymentMethod: z.string().max(20).default('cash'),
  payments: z.array(tenderSchema).max(5).optional(),
  notes: z.string().max(500).nullable().default(null),
})
export type BillDraft = z.infer<typeof draftInputSchema>

export async function saveBillDraft(admin: Admin, rawInput: unknown): Promise<BillingResult<{ draftKey: string }>> {
  const parsed = draftInputSchema.safeParse(rawInput)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'बिल सेव नहीं हो सका' }
  const d = parsed.data
  if (await queryOne('SELECT id FROM invoices WHERE idempotency_key = ?', [d.draftKey])) return { ok: false, error: 'यह बिल पक्का हो चुका है' }
  const customer = d.customerId ? await queryOne<{ name: string }>('SELECT name FROM customers WHERE id = ?', [d.customerId]) : null
  await execute(
    `INSERT INTO bill_drafts (draft_key, customer_id, customer_name, payload_json, item_count, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE customer_id = VALUES(customer_id), customer_name = VALUES(customer_name), payload_json = VALUES(payload_json), item_count = VALUES(item_count)`,
    [d.draftKey, customer ? d.customerId : null, customer?.name ?? null, JSON.stringify({ ...d, customerId: customer ? d.customerId : null }), d.items.length, admin.adminId],
  )
  return { ok: true, draftKey: d.draftKey }
}

export async function listBillDrafts(): Promise<{ draftKey: string; customerName: string | null; itemCount: number; updatedAt: string }[]> {
  const rows = await query<Record<string, unknown>>('SELECT draft_key, customer_name, item_count, updated_at FROM bill_drafts ORDER BY updated_at DESC LIMIT 30')
  return rows.map((r) => ({ draftKey: String(r.draft_key), customerName: (r.customer_name as string | null) ?? null, itemCount: Number(r.item_count), updatedAt: String(r.updated_at) }))
}

export async function getBillDraft(draftKey: string): Promise<BillDraft | null> {
  const row = await queryOne<{ payload_json: string }>('SELECT payload_json FROM bill_drafts WHERE draft_key = ?', [draftKey])
  if (!row) return null
  const parsed = draftInputSchema.safeParse(JSON.parse(row.payload_json))
  return parsed.success ? parsed.data : null
}

export async function deleteBillDraft(draftKey: string) {
  await execute('DELETE FROM bill_drafts WHERE draft_key = ?', [draftKey])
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
  areaRateSqft: number | null
  coverageSqft: number | null
  taxRate: number
  lineAmount: number
  returnedQty: number
}

export interface InvoiceReturn {
  id: number
  creditNoteNumber: string
  totalAmount: number
  creditAmount: number
  refundAmount: number
  reason: string
  createdAt: string
}

export interface InvoiceDetail extends InvoiceListItem {
  subtotal: number
  loadingCharge: number
  unloadingCharge: number
  transportCharge: number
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
  returnedAmount: number
  returns: InvoiceReturn[]
  items: InvoiceItemRow[]
  payments: { id: number; amount: number; method: string; note: string | null; paidOn: string }[]
}

export async function getInvoice(id: number): Promise<InvoiceDetail | null> {
  const rows = await query<Record<string, unknown>>('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id])
  const r = rows[0]
  if (!r) return null
  const items = await query<Record<string, unknown>>(
    'SELECT it.*, COALESCE((SELECT SUM(ri.pricing_qty) FROM invoice_return_items ri WHERE ri.invoice_item_id = it.id), 0) AS returned_qty FROM invoice_items it WHERE it.invoice_id = ? ORDER BY it.id',
    [id],
  )
  const returns = await query<Record<string, unknown>>('SELECT * FROM invoice_returns WHERE invoice_id = ? ORDER BY id', [id])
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
    loadingCharge: Number(r.loading_charge) || 0,
    unloadingCharge: Number(r.unloading_charge) || 0,
    transportCharge: Number(r.transport_charge) || 0,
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
    returnedAmount: Number(r.returned_amount) || 0,
    returns: returns.map((x) => ({
      id: Number(x.id),
      creditNoteNumber: String(x.credit_note_number),
      totalAmount: Number(x.total_amount) || 0,
      creditAmount: Number(x.credit_amount) || 0,
      refundAmount: Number(x.refund_amount) || 0,
      reason: String(x.reason),
      createdAt: String(x.created_at),
    })),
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
       areaRateSqft: it.area_rate_sqft == null ? null : Number(it.area_rate_sqft),
      taxRate: Number(it.tax_rate) || 0,
      lineAmount: Number(it.line_amount) || 0,
      returnedQty: Number(it.returned_qty) || 0,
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

export const paymentMethodLabel = (method: string | null | undefined) => (method === 'advance' ? 'अग्रिम से' : isPaymentMethod(method) ? PAYMENT_METHOD_LABELS[method] : method ?? '')
