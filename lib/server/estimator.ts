import { z } from 'zod'
import { makeSpace, ROOM_PRESETS, computeEstimate, type EstimateConfig, type EstimateResult, type ProductRef, type RoomType, type SpaceDeduction, type SpaceInput, type StairsInput } from '@/lib/retail/estimate'
import { fromPaise, toPaise } from '@/lib/retail/money'
import { isPaymentMethod, type PricingUnit } from '@/lib/retail/types'
import { writeAudit } from './audit'
import { createInvoice, type BillingResult } from './billing'
import { execute, query, queryOne, withTransaction } from './db'
import { lockProjectRevision } from './quotation-revisions'
import { randomUUID } from 'node:crypto'
import { listSellableProducts } from './retail-products'
import { getRetailSettings, istToday } from './retail-settings'

type Admin = { adminId: number; role: string }

const clamp = (value: unknown, min: number, max: number, fallback = 0) => {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.round(Math.min(max, Math.max(min, n)) * 1000) / 1000
}

const cleanText = (value: unknown, max: number): string | null => {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text ? text.slice(0, max) : null
}

const cleanRef = (value: unknown): ProductRef => {
  if (value === null || value === undefined || value === '' || value === 'null') return null
  return String(value).slice(0, 40)
}

const ROOM_TYPE_KEYS = Object.keys(ROOM_PRESETS) as RoomType[]

function sanitizeDeduction(raw: unknown): SpaceDeduction {
  const r = (raw ?? {}) as Record<string, unknown>
  const kind: SpaceDeduction['kind'] = r.kind === 'door' || r.kind === 'window' || r.kind === 'other' ? r.kind : 'other'
  return { kind, widthFt: clamp(r.widthFt, 0, 100), heightFt: clamp(r.heightFt, 0, 100), count: Math.floor(clamp(r.count, 0, 50)) }
}

function sanitizeStairs(raw: unknown, productId: ProductRef): StairsInput | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const steps = Math.floor(clamp(r.steps, 0, 200))
  return {
    steps,
    risers: Math.floor(clamp(r.risers ?? steps + 1, 0, 200)),
    widthFt: clamp(r.widthFt, 0, 50),
    treadDepthFt: clamp(r.treadDepthFt, 0, 20),
    riserHeightFt: clamp(r.riserHeightFt, 0, 5),
    landingCount: Math.floor(clamp(r.landingCount, 0, 20)),
    landingLengthFt: clamp(r.landingLengthFt, 0, 100),
    landingWidthFt: clamp(r.landingWidthFt, 0, 100),
    cladding: Boolean(r.cladding),
    claddingLengthFt: clamp(r.claddingLengthFt, 0, 500),
    claddingHeightFt: clamp(r.claddingHeightFt, 0, 50),
    productId,
  }
}

/** Rebuilds a trusted SpaceInput from request data; invalid values fall back to room-type defaults. */
export function sanitizeSpace(raw: unknown, index: number): SpaceInput {
  const r = (raw ?? {}) as Record<string, unknown>
  const type = ROOM_TYPE_KEYS.includes(r.type as RoomType) ? (r.type as RoomType) : 'other'
  const preset = ROOM_PRESETS[type]
  const lengthFt = clamp(r.lengthFt, 0, 500, preset.lengthFt)
  const widthFt = clamp(r.widthFt, 0, 500, preset.widthFt)
  const base = makeSpace(type, { id: String(r.id ?? `s${index + 1}`).slice(0, 40), name: cleanText(r.name, 80) ?? preset.hi, lengthFt: lengthFt || preset.lengthFt, widthFt: widthFt || preset.widthFt })
  const deductionsRaw = Array.isArray(r.deductions) ? r.deductions.slice(0, 20) : []
  const counterLengthRaw = r.counterLengthFt === undefined ? base.counterLengthFt : r.counterLengthFt
  return {
    ...base,
    assumed: Boolean(r.assumed),
    floorNo: Math.floor(clamp(r.floorNo, 0, 20)),
    wastagePct: r.wastagePct === null || r.wastagePct === undefined || r.wastagePct === '' ? null : clamp(r.wastagePct, 0, 30),
    sections: (Array.isArray(r.sections) ? r.sections.slice(0, 12) : []).map((raw) => {
      const s = (raw ?? {}) as Record<string, unknown>
      return { kind: s.kind === 'cut' ? ('cut' as const) : ('add' as const), lengthFt: clamp(s.lengthFt, 0, 500), widthFt: clamp(s.widthFt, 0, 500) }
    }),
    wallSides: [0, 1, 2, 3].map((i) => (Array.isArray(r.wallSides) ? r.wallSides[i] !== false : true)) as SpaceInput['wallSides'],
    accents: (Array.isArray(r.accents) ? r.accents.slice(0, 12) : []).map((raw) => {
      const a = (raw ?? {}) as Record<string, unknown>
      return { label: cleanText(a.label, 60) ?? '', widthFt: clamp(a.widthFt, 0, 200), heightFt: clamp(a.heightFt, 0, 50), productId: cleanRef(a.productId) }
    }),
    sinkSqft: clamp(r.sinkSqft, 0, 50),
    floor: r.floor === undefined ? base.floor : Boolean(r.floor),
    floorProductId: cleanRef(r.floorProductId),
    wallMode: r.wallMode === 'full' || r.wallMode === 'partial' || r.wallMode === 'none' ? r.wallMode : base.wallMode,
    wallHeightFt: clamp(r.wallHeightFt, 0, 50, base.wallHeightFt),
    wallProductId: cleanRef(r.wallProductId),
    skirting: r.skirting === undefined ? base.skirting : Boolean(r.skirting),
    skirtingHeightIn: clamp(r.skirtingHeightIn, 0, 60, base.skirtingHeightIn),
    skirtingProductId: cleanRef(r.skirtingProductId),
    counter: r.counter === undefined ? base.counter : Boolean(r.counter),
    counterLengthFt: clamp(counterLengthRaw, 0, 200, base.counterLengthFt),
    counterWidthFt: clamp(r.counterWidthFt, 0, 10, base.counterWidthFt),
    counterProductId: cleanRef(r.counterProductId),
    backsplash: r.backsplash === undefined ? base.backsplash : Boolean(r.backsplash),
    backsplashLengthFt: clamp(r.backsplashLengthFt, 0, 200, base.backsplashLengthFt),
    backsplashHeightFt: clamp(r.backsplashHeightFt, 0, 20, base.backsplashHeightFt),
    backsplashProductId: cleanRef(r.backsplashProductId),
    deductions: deductionsRaw.map(sanitizeDeduction),
    stairs: type === 'staircase' ? sanitizeStairs(r.stairs ?? base.stairs, cleanRef((r.stairs as Record<string, unknown> | undefined)?.productId)) : null,
  }
}

export const houseProjectInputSchema = z.object({
  id: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1, 'प्रोजेक्ट का नाम लिखें').max(150),
  customerId: z.preprocess((v) => (v === '' || v == null || v === 0 || v === '0' ? null : Number(v)), z.number().int().positive().nullable()),
  customerName: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(120).nullable()),
  customerMobile: z.preprocess((v) => (v === '' || v == null ? null : String(v).replace(/\D/g, '').slice(0, 15)), z.string().nullable()),
  siteLocation: z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(255).nullable()),
  houseLengthFt: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().min(0).max(2000).nullable()),
  houseWidthFt: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().min(0).max(2000).nullable()),
  floors: z.coerce.number().int().min(1).max(20).default(1),
  wastagePct: z.coerce.number().min(0).max(30).default(8),
  spaces: z.array(z.unknown()).max(80).default([]),
  config: z
    .object({
      adhesiveProductId: z.number().int().positive().nullable(),
      groutProductId: z.number().int().positive().nullable(),
      adhesiveBagCoverageSqft: z.number().min(1).max(1000),
      adhesiveBedMm: z.number().min(1).max(50),
      groutJointMm: z.number().min(0).max(30),
    })
    .partial()
    .default({}),
  status: z.enum(['draft', 'quotation']).default('draft'),
  reviseIssued: z.boolean().default(false),
})

export async function loadEstimatorContext() {
  const [settings, products] = await Promise.all([getRetailSettings(), listSellableProducts()])
  return { settings, products }
}

export async function saveHouseProject(admin: Admin, rawInput: unknown): Promise<BillingResult<{ id: number; projectNumber: string; totalPaise: number }>> {
  const parsed = houseProjectInputSchema.safeParse(rawInput)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'जानकारी ठीक नहीं' }
  const input = parsed.data
  const spaces = input.spaces.map(sanitizeSpace)
  if (spaces.length === 0) return { ok: false, error: 'कम से कम एक कमरा जोड़ें' }

  try {
    const { settings, products } = await loadEstimatorContext()
    const config: EstimateConfig = { ...settings.estimate, ...input.config, wastagePct: input.wastagePct }
    const result = computeEstimate(spaces, products, config)
    const total = fromPaise(result.totals.totalCostPaise)
    const payload = [
      input.title,
      input.customerId,
      input.customerName,
      input.customerMobile,
      input.siteLocation,
      input.houseLengthFt,
      input.houseWidthFt,
      input.floors,
      input.wastagePct,
      JSON.stringify(config),
      JSON.stringify(spaces),
      JSON.stringify(result),
      total,
      input.status,
    ]

    const shopSnapshot = JSON.stringify({ shopName: settings.shopName, shopAddress: settings.shopAddress, shopPhone: settings.shopPhone })
    return await withTransaction(async (conn) => {
      let revisionRootId: number | null = null
      let revisionNo = 1
      if (input.id) {
        const existing = await lockProjectRevision(input.id, conn)
        if (!existing) return { ok: false as const, error: 'प्रोजेक्ट नहीं मिला' }
        if (existing.latestId !== input.id) return { ok: false as const, error: 'इस कोटेशन का नया संशोधन मौजूद है — हिस्ट्री से उसे खोलें' }
        if (existing.row.status === 'converted' || existing.row.status === 'archived') return { ok: false as const, error: 'यह कोटेशन बंद है या बिल बन चुका है — नए प्रोजेक्ट से शुरू करें' }
        if (existing.row.status === 'quotation') {
          if (!input.reviseIssued) return { ok: false as const, error: 'जारी कोटेशन नहीं बदल सकता — नया संशोधन बनाएं' }
          revisionRootId = existing.rootId
          revisionNo = existing.latestRevision + 1
        } else {
          if (input.reviseIssued) return { ok: false as const, error: 'ड्राफ्ट को सीधे सेव करें' }
          await execute(
            "UPDATE house_projects SET title=?, customer_id=?, customer_name=?, customer_mobile=?, site_location=?, house_length_ft=?, house_width_ft=?, floors=?, wastage_pct=?, config_json=?, spaces_json=?, result_json=?, total_amount=?, status=?, issued_at=IF(?='quotation', UTC_TIMESTAMP(), NULL), quote_shop_json=IF(?='quotation', ?, NULL) WHERE id=? AND status='draft'",
            [...payload, input.status, input.status, shopSnapshot, input.id], conn,
          )
          await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: input.status === 'quotation' ? 'house_project.issue' : 'house_project.update', entityType: 'house_project', entityId: input.id, summary: 'Estimate saved: ' + input.title }, conn)
          return { ok: true as const, id: input.id, projectNumber: String(existing.row.project_number), totalPaise: result.totals.totalCostPaise }
        }
      } else if (input.reviseIssued) {
        return { ok: false as const, error: 'संशोधन के लिए पुराना कोटेशन चुनें' }
      }

      const yy = istToday().slice(2, 4)
      const inserted = await execute(
        "INSERT INTO house_projects (project_number,title,customer_id,customer_name,customer_mobile,site_location,house_length_ft,house_width_ft,floors,wastage_pct,config_json,spaces_json,result_json,total_amount,status,created_by_admin_id,revision_root_id,revision_no,issued_at,quote_shop_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,IF(?='quotation', UTC_TIMESTAMP(), NULL),IF(?='quotation', ?, NULL))",
        ['TMP-' + randomUUID().replace(/-/g, '').slice(0, 25), ...payload, admin.adminId, revisionRootId, revisionNo, input.status, input.status, shopSnapshot], conn,
      )
      const id = Number(inserted.insertId)
      const projectNumber = 'HS-' + yy + '-' + String(id).padStart(4, '0')
      await execute('UPDATE house_projects SET project_number=? WHERE id=?', [projectNumber, id], conn)
      await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: revisionRootId ? 'house_project.revise' : 'house_project.create', entityType: 'house_project', entityId: id, summary: 'Estimate saved: ' + input.title, metadata: { revisionRootId, revisionNo, previousId: input.id ?? null } }, conn)
      return { ok: true as const, id, projectNumber, totalPaise: result.totals.totalCostPaise }
    })
  } catch (error) {
    console.error('saveHouseProject failed', error)
    return { ok: false, error: 'हिसाब सेव नहीं हो सका — फिर कोशिश करें' }
  }
}

export interface HouseProjectListItem {
  id: number
  projectNumber: string
  title: string
  customerId: number | null
  customerName: string | null
  totalAmount: number
  status: 'draft' | 'quotation' | 'converted' | 'archived'
  createdAt: string
  spaceCount: number
  revisionNo: number
  rootId: number
  latestId: number
  issuedAt: string | null
}

export async function listHouseProjects(limit = 60): Promise<HouseProjectListItem[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT hp.id, hp.project_number, hp.title, hp.customer_id, CASE WHEN hp.status='draft' THEN COALESCE(c.name,hp.customer_name) ELSE hp.customer_name END AS customer_name, hp.total_amount, hp.status, hp.created_at, hp.revision_no, COALESCE(hp.revision_root_id,hp.id) AS root_id, hp.issued_at,
       (SELECT h.id FROM house_projects h WHERE h.id=COALESCE(hp.revision_root_id,hp.id) OR h.revision_root_id=COALESCE(hp.revision_root_id,hp.id) ORDER BY h.revision_no DESC,h.id DESC LIMIT 1) AS latest_id,
       LENGTH(hp.spaces_json) - LENGTH(REPLACE(hp.spaces_json, '"type"', '')) AS space_marker
     FROM house_projects hp LEFT JOIN customers c ON c.id = hp.customer_id ORDER BY hp.id DESC LIMIT ${Math.min(Math.max(limit, 1), 200)}`,
  )
  return rows.map((r) => ({
    id: Number(r.id),
    projectNumber: String(r.project_number),
    title: String(r.title),
    customerId: r.customer_id == null ? null : Number(r.customer_id),
    customerName: (r.customer_name as string | null) ?? null,
    totalAmount: Number(r.total_amount) || 0,
    status: (r.status as HouseProjectListItem['status']) ?? 'draft',
    createdAt: String(r.created_at),
    revisionNo: Number(r.revision_no) || 1,
    rootId: Number(r.root_id), latestId: Number(r.latest_id), issuedAt: (r.issued_at as string | null) ?? null,
    // Each space object carries exactly one "type" key, so the marker count is the room count.
    spaceCount: Math.max(0, Number(r.space_marker) || 0),
  }))
}

export interface HouseProjectDetail extends HouseProjectListItem {
  customerMobile: string | null
  siteLocation: string | null
  houseLengthFt: number | null
  houseWidthFt: number | null
  floors: number
  wastagePct: number
  convertedInvoiceId: number | null
  config: EstimateConfig
  spaces: SpaceInput[]
  result: EstimateResult
  snapshotVerified: boolean
  quoteShop: { shopName: string; shopAddress: string | null; shopPhone: string | null } | null
}

export async function getHouseProject(id: number): Promise<HouseProjectDetail | null> {
  const row = await queryOne<Record<string, unknown>>('SELECT * FROM house_projects WHERE id = ? LIMIT 1', [id])
  if (!row) return null
  let spaces: SpaceInput[] = []
  try {
    const parsed = JSON.parse(String(row.spaces_json ?? '[]'))
    spaces = Array.isArray(parsed) ? parsed.map(sanitizeSpace) : []
  } catch {
    spaces = []
  }
  const wastagePct = row.wastage_pct == null ? 8 : Number(row.wastage_pct)
  const { settings, products } = await loadEstimatorContext()
  // Issued quotations retain the stored snapshot; draft calculations may use current rates.
  let saved: Partial<EstimateConfig> = {}
  try {
    saved = JSON.parse(String(row.config_json || '{}'))
  } catch {
    saved = {}
  }
  const config: EstimateConfig = { ...settings.estimate, ...saved, wastagePct }
  let result = computeEstimate(spaces, products, config)
  let snapshotVerified = false
  if (row.status !== 'draft' && row.result_json) {
    try {
      const snapshot = JSON.parse(String(row.result_json)) as EstimateResult
      if (snapshot.totals && Number.isFinite(snapshot.totals.totalCostPaise) && Array.isArray(snapshot.materials) && Array.isArray(snapshot.extras) && Array.isArray(snapshot.spaces) && Array.isArray(snapshot.unassigned)) {
        result = snapshot
        snapshotVerified = true
      }
    } catch { /* malformed historic snapshot may be viewed as a recovered draft only */ }
  }
  let quoteShop: HouseProjectDetail['quoteShop'] = null
  try {
    const snapshot = JSON.parse(String(row.quote_shop_json ?? 'null'))
    if (snapshot && typeof snapshot.shopName === 'string') quoteShop = { shopName: snapshot.shopName, shopAddress: typeof snapshot.shopAddress === 'string' ? snapshot.shopAddress : null, shopPhone: typeof snapshot.shopPhone === 'string' ? snapshot.shopPhone : null }
  } catch { /* old quotes did not snapshot shop metadata */ }
  const rootId = Number(row.revision_root_id ?? row.id)
  const latest = await queryOne<{ id: number }>('SELECT id FROM house_projects WHERE id=? OR revision_root_id=? ORDER BY revision_no DESC,id DESC LIMIT 1', [rootId, rootId])
  return {
    id: Number(row.id),
    projectNumber: String(row.project_number),
    title: String(row.title),
    customerId: row.customer_id == null ? null : Number(row.customer_id),
    customerName: (row.customer_name as string | null) ?? null,
    customerMobile: (row.customer_mobile as string | null) ?? null,
    siteLocation: (row.site_location as string | null) ?? null,
    houseLengthFt: row.house_length_ft == null ? null : Number(row.house_length_ft),
    houseWidthFt: row.house_width_ft == null ? null : Number(row.house_width_ft),
    floors: Number(row.floors) || 1,
    wastagePct,
    config,
    totalAmount: fromPaise(result.totals.totalCostPaise),
    status: (row.status as HouseProjectDetail['status']) ?? 'draft',
    createdAt: String(row.created_at),
    spaceCount: spaces.length,
    revisionNo: Number(row.revision_no) || 1, rootId, latestId: Number(latest?.id ?? row.id), issuedAt: (row.issued_at as string | null) ?? null, snapshotVerified, quoteShop,
    convertedInvoiceId: row.converted_invoice_id == null ? null : Number(row.converted_invoice_id),
    spaces,
    result,
  }
}

/**
 * Turns an approved quotation into a final invoice. Stock is deducted only here, by createInvoice,
 * never while estimating or quoting.
 */
export async function convertProjectToInvoice(
  admin: Admin,
  projectId: number,
  options: { received?: number; paymentMethod?: string; discount?: { type: 'amount' | 'percent'; value: number } | null; expectedTotalPaise?: number | null },
): Promise<BillingResult<{ invoiceId: number; invoiceNumber: string; duplicate: boolean }>> {
  const project = await getHouseProject(projectId)
  if (!project) return { ok: false, error: 'प्रोजेक्ट नहीं मिला' }
  if (project.latestId !== project.id) return { ok: false, error: 'पुराना कोटेशन — नवीनतम संशोधन खोलें' }
  if (project.status === 'draft' || project.status === 'archived') return { ok: false, error: 'पहले कोटेशन जारी करें' }
  if (!project.snapshotVerified) return { ok: false, error: 'कोटेशन का पुराना हिसाब अधूरा है — नया संशोधन बनाएं' }
  if (project.convertedInvoiceId) {
    const invoice = await queryOne<{ id: number; invoice_number: string; status: string }>('SELECT id, invoice_number, status FROM invoices WHERE id = ?', [project.convertedInvoiceId])
    if (invoice && invoice.status === 'final') return { ok: true, invoiceId: Number(invoice.id), invoiceNumber: invoice.invoice_number, duplicate: true }
  }
  if (project.result.unassigned.length > 0) return { ok: false, error: 'सभी जगहों का सामान चुनें या अनचाही सतह हटाएं, फिर बिल बनाएं' }
  const items: { productId: number; variantId: number | null; quantity: number; unit: PricingUnit }[] = []
  for (const m of project.result.materials) {
    if (m.pricingQty > 0) items.push({ productId: m.productId, variantId: m.variantId, quantity: m.pricingQty, unit: m.pricingUnit })
  }
  for (const extra of project.result.extras) if (extra.bill) items.push(extra.bill)
  if (items.length === 0) return { ok: false, error: 'कोटेशन में कोई सामान नहीं — पहले प्रोडक्ट चुनें' }

  const invoice = await createInvoice(admin, {
    // Tied to the project, so two phones converting the same quotation still make one bill.
    idempotencyKey: `project-${project.id}-after-${project.convertedInvoiceId ?? 0}`,
    customerId: project.customerId,
    customerName: project.customerName,
    customerMobile: project.customerMobile,
    items,
    discount: options.discount ?? null,
    expectedTotalPaise: options.expectedTotalPaise ?? project.result.totals.totalCostPaise,
    received: options.received ?? 0,
    paymentMethod: isPaymentMethod(options.paymentMethod) ? options.paymentMethod : 'cash',
    notes: `कोटेशन ${project.projectNumber} — ${project.title}`,
    source: 'quotation',
    sourceProjectId: project.id,
  })
  if (!invoice.ok) return invoice
  return { ok: true, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, duplicate: invoice.duplicate }
}

export async function listHouseProjectHistory(projectId: number) {
  const parent = await queryOne<{ id: number; revision_root_id: number | null }>('SELECT id, revision_root_id FROM house_projects WHERE id=?', [projectId])
  if (!parent) return []
  const root = Number(parent.revision_root_id ?? parent.id)
  return query<{ id: number; project_number: string; revision_no: number; total_amount: number | string; status: string; created_at: string; issued_at: string | null; converted_invoice_id: number | null }>('SELECT id, project_number,revision_no,total_amount,status,created_at,issued_at,converted_invoice_id FROM house_projects WHERE id=? OR revision_root_id=? ORDER BY revision_no DESC,id DESC', [root,root])
}

export const projectTotalPaise = (row: { total_amount: string | number }) => toPaise(row.total_amount)

