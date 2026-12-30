import { z } from 'zod'
import { fromPaise, toPaise } from '@/lib/retail/money'
import { isPaymentMethod, type CustomerRecord, type PaymentMethod } from '@/lib/retail/types'
import { writeAudit } from './audit'
import { execute, query, queryOne, withTransaction } from './db'
import { istToday } from './retail-settings'

type Admin = { adminId: number; role: string }

type CustomerRow = {
  id: number
  name: string
  mobile: string | null
  address: string | null
  photo_url: string | null
  notes: string | null
  status: string
  created_at: string
  outstanding?: string | number | null
  total_billed?: string | number | null
  invoice_count?: number | null
}

const CUSTOMER_SELECT = `SELECT c.id, c.name, c.mobile, c.address, c.photo_url, c.notes, c.status, c.created_at,
  (SELECT COALESCE(SUM(i.balance_amount), 0) FROM invoices i WHERE i.customer_id = c.id AND i.status = 'final') AS outstanding,
  (SELECT COALESCE(SUM(i.total_amount), 0) FROM invoices i WHERE i.customer_id = c.id AND i.status = 'final') AS total_billed,
  (SELECT COUNT(*) FROM invoices i WHERE i.customer_id = c.id AND i.status = 'final') AS invoice_count
  FROM customers c`

function mapCustomer(row: CustomerRow): CustomerRecord {
  return {
    id: Number(row.id),
    name: row.name,
    mobile: row.mobile,
    address: row.address,
    photoUrl: row.photo_url,
    notes: row.notes,
    outstandingPaise: toPaise(row.outstanding ?? 0),
    totalBilledPaise: toPaise(row.total_billed ?? 0),
    createdAt: row.created_at,
  }
}

export async function listCustomers(search?: string, page?: { limit: number; offset: number }): Promise<(CustomerRecord & { invoiceCount: number })[]> {
  const term = (search ?? '').trim()
  const paging = page ? ` LIMIT ${Math.max(1, Math.min(200, Math.floor(page.limit)))} OFFSET ${Math.max(0, Math.floor(page.offset))}` : ''
  const rows = term
    ? await query<CustomerRow>(
        `${CUSTOMER_SELECT} WHERE c.status = 'active' AND (c.name LIKE ? OR c.mobile LIKE ?) ORDER BY c.name, c.id${paging}`,
        [`%${term}%`, `%${term}%`],
      )
    : await query<CustomerRow>(`${CUSTOMER_SELECT} WHERE c.status = 'active' ORDER BY c.name, c.id${paging}`)
  return rows.map((r) => ({ ...mapCustomer(r), invoiceCount: Number(r.invoice_count) || 0 }))
}

export async function getCustomerSummary(search?: string) {
  const term = (search ?? '').trim()
  const row = await queryOne<{ count: number; outstanding: number | string }>(`SELECT COUNT(*) AS count, COALESCE(SUM((SELECT COALESCE(SUM(i.balance_amount),0) FROM invoices i WHERE i.customer_id=c.id AND i.status='final')),0) AS outstanding FROM customers c WHERE c.status='active' ${term ? 'AND (c.name LIKE ? OR c.mobile LIKE ?)' : ''}`, term ? [`%${term}%`, `%${term}%`] : [])
  return { count: Number(row?.count ?? 0), outstandingPaise: toPaise(row?.outstanding ?? 0) }
}

export async function getCustomer(id: number): Promise<(CustomerRecord & { invoiceCount: number }) | null> {
  const rows = await query<CustomerRow>(`${CUSTOMER_SELECT} WHERE c.id = ? LIMIT 1`, [id])
  return rows[0] ? { ...mapCustomer(rows[0]), invoiceCount: Number(rows[0].invoice_count) || 0 } : null
}

export const customerInputSchema = z.object({
  name: z.string().trim().min(2, 'ग्राहक का नाम लिखें').max(120),
  mobile: z.preprocess((v) => (v === '' || v == null ? null : String(v).replace(/\D/g, '')), z.string().max(15, 'मोबाइल नंबर ठीक नहीं').nullable()),
  address: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(255).nullable()),
  notes: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(500).nullable()),
  photoUrl: z.preprocess((v) => (v === '' || v === null ? null : v), z.string().max(500).nullable().optional()),
})

export async function saveCustomer(admin: Admin, id: number | null, input: z.infer<typeof customerInputSchema>): Promise<{ ok: true; id: number; name: string } | { ok: false; error: string }> {
  if (input.mobile && input.mobile.length < 10) return { ok: false, error: 'मोबाइल नंबर 10 अंकों का हो' }
  if (input.mobile) {
    const dup = await queryOne<{ id: number; name: string }>('SELECT id, name FROM customers WHERE mobile = ? AND (? IS NULL OR id <> ?) LIMIT 1', [input.mobile, id, id ?? 0])
    if (dup) return { ok: false, error: `यह मोबाइल नंबर पहले से ${dup.name} के नाम पर है` }
  }
  if (id) {
    const res = await execute('UPDATE customers SET name = ?, mobile = ?, address = ?, notes = ?, photo_url = CASE WHEN ? THEN photo_url ELSE ? END WHERE id = ?', [input.name, input.mobile, input.address, input.notes, input.photoUrl === undefined, input.photoUrl ?? null, id])
    if (res.affectedRows === 0) return { ok: false, error: 'ग्राहक नहीं मिला' }
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'customer.update', entityType: 'customer', entityId: id, summary: `Customer updated: ${input.name}` })
    return { ok: true, id, name: input.name }
  }
  const res = await execute('INSERT INTO customers (name, mobile, address, notes, photo_url, created_by_admin_id) VALUES (?, ?, ?, ?, ?, ?)', [input.name, input.mobile, input.address, input.notes, input.photoUrl ?? null, admin.adminId])
  const newId = Number(res.insertId)
  await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'customer.create', entityType: 'customer', entityId: newId, summary: `Customer created: ${input.name}` })
  return { ok: true, id: newId, name: input.name }
}

export const paymentInputSchema = z.object({
  customerId: z.coerce.number().int().positive('ग्राहक चुनें'),
  invoiceId: z.preprocess((v) => (v === '' || v == null || v === 0 || v === '0' ? null : Number(v)), z.number().int().positive().nullable()),
  amount: z.coerce.number().positive('राशि 0 से ज़्यादा हो').max(100_000_000),
  method: z.string().optional(),
  note: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(255).nullable()),
  paidOn: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  idempotencyKey: z.string().trim().min(8).max(70).nullish(),
})

/**
 * Records money received from a customer and settles their unpaid invoices (the chosen invoice
 * first, otherwise oldest first). Invoice balances, payment history and the audit log always
 * change together in one transaction.
 */
export async function recordPayment(
  admin: Admin,
  input: z.infer<typeof paymentInputSchema>,
): Promise<{ ok: true; appliedPaise: number; invoiceIds: number[] } | { ok: false; error: string }> {
  const method: PaymentMethod = isPaymentMethod(input.method) ? input.method : 'cash'
  const amountPaise = toPaise(input.amount)
  const paidOn = input.paidOn ?? istToday()
  if (amountPaise <= 0) return { ok: false, error: 'राशि 0 से ज़्यादा हो' }

  try {
    return await withTransaction(async (conn) => {
      const customer = await queryOne<{ id: number; name: string }>('SELECT id, name FROM customers WHERE id = ? LIMIT 1 FOR UPDATE', [input.customerId], conn)
      if (!customer) return { ok: false as const, error: 'ग्राहक नहीं मिला' }
      if (input.idempotencyKey) {
        // The customer row is locked, so a repeated tap waits here and then finds the first payment.
        const posted = await query<{ invoice_id: number; amount: string | number }>('SELECT invoice_id, amount FROM invoice_payments WHERE idempotency_key LIKE ?', [`${input.idempotencyKey}#%`], conn)
        if (posted.length > 0) return { ok: true as const, appliedPaise: posted.reduce((sum, p) => sum + toPaise(p.amount), 0), invoiceIds: posted.map((p) => Number(p.invoice_id)) }
      }

      const invoices = await query<{ id: number; invoice_number: string; balance_amount: string | number }>(
        input.invoiceId
          ? "SELECT id, invoice_number, balance_amount FROM invoices WHERE id = ? AND customer_id = ? AND status = 'final' AND balance_amount > 0 FOR UPDATE"
          : "SELECT id, invoice_number, balance_amount FROM invoices WHERE customer_id = ? AND status = 'final' AND balance_amount > 0 ORDER BY created_at, id FOR UPDATE",
        input.invoiceId ? [input.invoiceId, input.customerId] : [input.customerId],
        conn,
      )
      if (input.invoiceId && invoices.length === 0) return { ok: false as const, error: 'इस बिल पर कुछ बाकी नहीं है' }
      const totalOutstanding = invoices.reduce((sum, inv) => sum + toPaise(inv.balance_amount), 0)
      if (totalOutstanding <= 0) return { ok: false as const, error: 'इस ग्राहक का कोई बकाया नहीं है' }
      if (amountPaise > totalOutstanding) {
        return { ok: false as const, error: `बकाया सिर्फ ₹${fromPaise(totalOutstanding).toLocaleString('en-IN')} है — इतना ही जमा लें` }
      }

      let remaining = amountPaise
      const touched: number[] = []
      for (const inv of invoices) {
        if (remaining <= 0) break
        const balance = toPaise(inv.balance_amount)
        const apply = Math.min(balance, remaining)
        if (apply <= 0) continue
        const newBalance = balance - apply
        const status = newBalance === 0 ? 'paid' : 'partial'
        await execute(
          'UPDATE invoices SET received_amount = received_amount + ?, balance_amount = ?, payment_status = ?, payment_method = ? WHERE id = ?',
          [fromPaise(apply), fromPaise(newBalance), status, method, inv.id],
          conn,
        )
        await execute(
          'INSERT INTO invoice_payments (invoice_id, customer_id, amount, method, note, paid_on, created_by_admin_id, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [inv.id, input.customerId, fromPaise(apply), method, input.note ?? `भुगतान — ${inv.invoice_number}`, paidOn, admin.adminId, input.idempotencyKey ? `${input.idempotencyKey}#${touched.length}` : null],
          conn,
        )
        touched.push(inv.id)
        remaining -= apply
      }
      await writeAudit(
        { actorType: 'admin', actorId: admin.adminId, action: 'payment.record', entityType: 'customer', entityId: input.customerId, summary: `Payment ₹${fromPaise(amountPaise)} from ${customer.name}`, metadata: { invoices: touched, method } },
        conn,
      )
      return { ok: true as const, appliedPaise: amountPaise - remaining, invoiceIds: touched }
    })
  } catch (error) {
    console.error('recordPayment failed', error)
    return { ok: false, error: 'भुगतान दर्ज नहीं हो सका — फिर कोशिश करें' }
  }
}

export interface CustomerPaymentRow {
  id: number
  invoiceId: number | null
  invoiceNumber: string | null
  amount: number
  method: string
  note: string | null
  paidOn: string
  createdAt: string
  customerId: number | null
  customerName: string | null
  adminName: string | null
}

export async function listPayments(options: { customerId?: number; limit?: number } = {}): Promise<CustomerPaymentRow[]> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const rows = await query<Record<string, unknown>>(
    `SELECT p.id, p.invoice_id, p.customer_id, p.amount, p.method, p.note, p.paid_on, p.created_at, i.invoice_number, c.name AS customer_name, a.name AS admin_name
     FROM invoice_payments p LEFT JOIN invoices i ON i.id = p.invoice_id LEFT JOIN customers c ON c.id = p.customer_id LEFT JOIN admins a ON a.id = p.created_by_admin_id
     ${options.customerId ? 'WHERE p.customer_id = ?' : ''} ORDER BY p.id DESC LIMIT ${limit}`,
    options.customerId ? [options.customerId] : [],
  )
  return rows.map((r) => ({
    id: Number(r.id),
    invoiceId: r.invoice_id == null ? null : Number(r.invoice_id),
    invoiceNumber: (r.invoice_number as string | null) ?? null,
    amount: Number(r.amount) || 0,
    method: String(r.method),
    note: (r.note as string | null) ?? null,
    paidOn: String(r.paid_on),
    createdAt: String(r.created_at),
    customerId: r.customer_id == null ? null : Number(r.customer_id),
    customerName: (r.customer_name as string | null) ?? null,
    adminName: (r.admin_name as string | null) ?? null,
  }))
}
