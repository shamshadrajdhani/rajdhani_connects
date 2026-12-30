import { toPaise } from '@/lib/retail/money'
import { writeAudit } from './audit'
import { execute, queryOne, type Conn } from './db'

/** The root row is the single mutex for creating revisions, editing a draft and converting a quote. */
export async function lockProjectRevision(id: number, conn: Conn) {
  const hint = await queryOne<{ id: number; revision_root_id: number | null }>('SELECT id, revision_root_id FROM house_projects WHERE id=?', [id], conn)
  if (!hint) return null
  const rootId = Number(hint.revision_root_id ?? hint.id)
  if (!await queryOne('SELECT id FROM house_projects WHERE id=? FOR UPDATE', [rootId], conn)) return null
  const row = await queryOne<Record<string, unknown>>('SELECT * FROM house_projects WHERE id=? FOR UPDATE', [id], conn)
  const latest = await queryOne<{ id: number; revision_no: number }>('SELECT id, revision_no FROM house_projects WHERE id=? OR revision_root_id=? ORDER BY revision_no DESC, id DESC LIMIT 1 FOR UPDATE', [rootId, rootId], conn)
  if (!row || !latest) return null
  return { rootId, row, latestId: Number(latest.id), latestRevision: Number(latest.revision_no) }
}

type Item = { productId: number; variantId: number | null; quantity: number; unit: string }
type InvoiceGuardInput = { source: string; sourceProjectId: number | null; idempotencyKey: string; customerId: number | null; expectedTotalPaise?: number | null; discount: unknown; items: Item[] }
type Existing = { id: number; invoiceNumber: string; totalPaise: number }
type Guard = { ok: true; existing?: Existing } | { ok: false; error: string }

function canonicalItems(items: Item[]): string {
  return items.map(i => [Number(i.productId), Number(i.variantId ?? 0), Number(i.quantity), String(i.unit)].join(':')).sort().join('|')
}

/**
 * Invoked INSIDE createInvoice's transaction, before product locks. No nested pool calls.
 * The same root mutex serializes conversion and revision; an old revision cannot sell stock.
 */
export async function lockQuotationForInvoice(input: InvoiceGuardInput, conn: Conn): Promise<Guard> {
  if (input.source !== 'quotation' || !input.sourceProjectId) return { ok: false, error: 'सही कोटेशन चुनें' }
  const locked = await lockProjectRevision(input.sourceProjectId, conn)
  if (!locked) return { ok: false, error: 'कोटेशन नहीं मिला' }
  const { row, latestId } = locked
  if (latestId !== input.sourceProjectId || row.status === 'archived' || row.status === 'draft') return { ok: false, error: 'यह कोटेशन पुराना है या जारी नहीं हुआ — नया कोटेशन खोलें' }

  if (row.converted_invoice_id) {
    const prior = await queryOne<{ id: number; invoice_number: string; total_amount: number | string; status: string }>('SELECT id, invoice_number, total_amount, status FROM invoices WHERE id=? FOR UPDATE', [row.converted_invoice_id], conn)
    if (prior?.status === 'final') return { ok: true, existing: { id: Number(prior.id), invoiceNumber: prior.invoice_number, totalPaise: toPaise(prior.total_amount) } }
    if (!prior || prior.status !== 'cancelled') return { ok: false, error: 'पुराने बिल की स्थिति जांचें' }
  }
  if (input.idempotencyKey !== 'project-' + input.sourceProjectId + '-after-' + (row.converted_invoice_id ?? 0)) return { ok: false, error: 'कोटेशन की स्थिति बदली — फिर से खोलें' }
  if (Number(row.customer_id ?? 0) !== Number(input.customerId ?? 0)) return { ok: false, error: 'कोटेशन का ग्राहक बदला है' }
  // Issued goods and quantities must be identical to the saved snapshot even for direct action calls.
  try {
    const snapshot = JSON.parse(String(row.result_json))
    if (!snapshot.totals || !Array.isArray(snapshot.materials) || !Array.isArray(snapshot.extras) || !Array.isArray(snapshot.unassigned) || snapshot.unassigned.length) throw Error('invalid snapshot')
    const items: Item[] = snapshot.materials.filter((m: { pricingQty: number }) => m.pricingQty > 0).map((m: { productId: number; variantId: number | null; pricingQty: number; pricingUnit: string }) => ({ productId: m.productId, variantId: m.variantId, quantity: m.pricingQty, unit: m.pricingUnit }))
    for (const extra of snapshot.extras) if (extra.bill) items.push(extra.bill)
    if (canonicalItems(items) !== canonicalItems(input.items)) return { ok: false, error: 'कोटेशन का सामान बदल गया है — नया संशोधन बनाएं' }
    if (!input.discount && input.expectedTotalPaise !== snapshot.totals.totalCostPaise) return { ok: false, error: 'कोटेशन की रकम बदली है — नया संशोधन बनाएं' }
  } catch {
    return { ok: false, error: 'पुराना कोटेशन अधूरा है — नया संशोधन बनाएं' }
  }
  return { ok: true }
}

export async function markQuotationConverted(admin: { adminId: number; role: string }, projectId: number, invoiceId: number, invoiceNumber: string, conn: Conn) {
  await execute("UPDATE house_projects SET status='converted', converted_invoice_id=? WHERE id=?", [invoiceId, projectId], conn)
  await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'house_project.convert', entityType: 'house_project', entityId: projectId, summary: 'Quotation converted to ' + invoiceNumber }, conn)
}

