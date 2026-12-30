import { z } from 'zod'
import { convertQuantity, isAreaMaterial, MM_PER_FT } from '@/lib/retail/units'
import { isPricingUnit, PRICING_UNITS, type CategoryCard, type PricingUnit, type RetailProduct } from '@/lib/retail/types'
import { checkUnassignedReduction } from './retail-lots'
import { writeAudit } from './audit'
import { execute, query, queryOne, withTransaction, type Conn } from './db'

type Admin = { adminId: number; role: string }

type ProductRow = Record<string, unknown> & {
  id: number
  category_id: number
  name: string
  hindi_name: string | null
  aliases: string | null
  brand: string | null
  unit: string | null
  subcategory: string | null
  material: string | null
  colour: string | null
  finish: string | null
  thickness_mm: number | null
  purchase_price: string | number
  selling_price: string | number
  pricing_unit: string
  pieces_per_box: number | null
  coverage_per_box: string | number | null
  stock_qty: string | number
  min_stock: string | number
  tax_rate: string | number
  image_url: string | null
  texture_url: string | null
  tile_width_mm: number | null
  tile_height_mm: number | null
  description: string | null
  reward_points: number | null
  scheme_label?: string | null
  display_order?: number
  status: 'active' | 'inactive'
  category_name?: string | null
  category_hindi_name?: string | null
  category_slug?: string | null
  category_image?: string | null
  variant_count?: number
}

const PRODUCT_SELECT = `SELECT p.*, c.name AS category_name, c.hindi_name AS category_hindi_name, c.slug AS category_slug, c.image_url AS category_image,
  (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id AND v.status = 'active') AS variant_count
  FROM products p JOIN product_categories c ON c.id = p.category_id`

const n = (value: unknown): number => (value == null ? 0 : Number(value) || 0)
const pricingUnitOf = (value: unknown): PricingUnit => (isPricingUnit(value) ? value : 'piece')

export function mapProductRow(row: ProductRow): RetailProduct {
  return {
    id: Number(row.id),
    categoryId: Number(row.category_id),
    variantId: null,
    name: row.name,
    hindiName: row.hindi_name,
    aliases: row.aliases,
    brand: row.brand,
    unit: row.unit,
    subcategory: row.subcategory,
    material: row.material,
    colour: row.colour,
    finish: row.finish,
    thicknessMm: row.thickness_mm,
    purchasePrice: n(row.purchase_price),
    sellingPrice: n(row.selling_price),
    rate: n(row.selling_price),
    pricingUnit: pricingUnitOf(row.pricing_unit),
    piecesPerBox: row.pieces_per_box,
    coveragePerBoxSqft: row.coverage_per_box == null ? null : n(row.coverage_per_box),
    sizeWidthFt: row.size_width_ft == null ? null : n(row.size_width_ft),
    sizeHeightFt: row.size_height_ft == null ? null : n(row.size_height_ft),
    areaRateSqft: row.area_rate_sqft == null ? null : n(row.area_rate_sqft),
    areaBilling: !['kg','bag','rft','rm'].includes(row.pricing_unit) && isAreaMaterial(row.category_name, row.name, row.hindi_name, row.material),
    tileWidthMm: row.tile_width_mm,
    tileHeightMm: row.tile_height_mm,
    stockQty: n(row.stock_qty),
    minStock: n(row.min_stock),
    taxRatePct: n(row.tax_rate),
    imageUrl: row.image_url,
    textureUrl: row.texture_url,
    description: row.description,
    rewardPoints: row.reward_points,
    schemeLabel: row.scheme_label ?? null,
    displayOrder: n(row.display_order),
    status: row.status,
    categoryName: row.category_name ?? null,
    categoryHindiName: row.category_hindi_name ?? null,
    categorySlug: row.category_slug ?? null,
    categoryImage: row.category_image ?? null,
    variantLabel: null,
    variantCount: n(row.variant_count),
  }
}

export async function listCategories(): Promise<CategoryCard[]> {
  const rows = await query<(Record<string, unknown> & { product_count: number })>(
    `SELECT c.id, c.slug, c.name, c.hindi_name, c.image_url, c.display_order, c.status,
       (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.status = 'active') AS product_count
     FROM product_categories c ORDER BY c.display_order, c.name`,
  )
  return rows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug),
    name: String(r.name),
    hindiName: (r.hindi_name as string | null) ?? null,
    imageUrl: (r.image_url as string | null) ?? null,
    productCount: Number(r.product_count) || 0,
    status: r.status === 'inactive' ? 'inactive' : 'active',
    displayOrder: Number(r.display_order) || 0,
  }))
}

export async function listProducts(options: { categoryId?: number; includeInactive?: boolean } = {}): Promise<RetailProduct[]> {
  const where: string[] = []
  const params: unknown[] = []
  if (options.categoryId) {
    where.push('p.category_id = ?')
    params.push(options.categoryId)
  }
  if (!options.includeInactive) where.push("p.status = 'active'")
  const rows = await query<ProductRow>(`${PRODUCT_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY c.display_order, p.display_order, p.name`, params)
  return rows.map(mapProductRow)
}

type VariantRow = {
  size_width_ft?: string | number | null
  size_height_ft?: string | number | null
  area_rate_sqft?: string | number | null
  id: number
  product_id: number
  label: string
  length_mm: number | null
  width_mm: number | null
  thickness_mm: number | null
  finish: string | null
  colour: string | null
  image_url: string | null
  texture_url: string | null
  purchase_price: string | number
  selling_price: string | number
  pricing_unit: string
  pieces_per_box: number | null
  coverage_per_box: string | number | null
  stock_qty: string | number
  min_stock: string | number
  status: 'active' | 'inactive'
  display_order: number
}

export interface ProductVariant {
  id: number
  productId: number
  label: string
  lengthMm: number | null
  widthMm: number | null
  sizeWidthFt: number | null
  sizeHeightFt: number | null
  areaRateSqft: number | null
  thicknessMm: number | null
  finish: string | null
  colour: string | null
  imageUrl: string | null
  purchasePrice: number
  sellingPrice: number
  pricingUnit: PricingUnit
  piecesPerBox: number | null
  coveragePerBoxSqft: number | null
  stockQty: number
  minStock: number
  status: 'active' | 'inactive'
}

export async function listVariants(productId: number): Promise<ProductVariant[]> {
  const rows = await query<VariantRow>('SELECT * FROM product_variants WHERE product_id = ? ORDER BY display_order, id', [productId])
  return rows.map((v) => ({
    id: Number(v.id),
    productId: Number(v.product_id),
    label: v.label,
    lengthMm: v.length_mm,
    widthMm: v.width_mm,
    sizeWidthFt: v.size_width_ft == null ? null : n(v.size_width_ft),
    sizeHeightFt: v.size_height_ft == null ? null : n(v.size_height_ft),
    areaRateSqft: v.area_rate_sqft == null ? null : n(v.area_rate_sqft),
    thicknessMm: v.thickness_mm,
    finish: v.finish,
    colour: v.colour,
    imageUrl: v.image_url,
    purchasePrice: n(v.purchase_price),
    sellingPrice: n(v.selling_price),
    pricingUnit: pricingUnitOf(v.pricing_unit),
    piecesPerBox: v.pieces_per_box,
    coveragePerBoxSqft: v.coverage_per_box == null ? null : n(v.coverage_per_box),
    stockQty: n(v.stock_qty),
    minStock: n(v.min_stock),
    status: v.status,
  }))
}

/**
 * Every sellable item: parent products plus their active variants (each variant with its own
 * dimensions, rate and stock). Used by billing, the house estimator and voice matching.
 */
export async function listSellableProducts(): Promise<RetailProduct[]> {
  const products = await listProducts()
  const variants = await query<VariantRow>(
    "SELECT v.* FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.status = 'active' AND p.status = 'active' ORDER BY v.product_id, v.display_order, v.id",
  )
  const byProduct = new Map<number, VariantRow[]>()
  for (const v of variants) {
    const list = byProduct.get(Number(v.product_id)) ?? []
    list.push(v)
    byProduct.set(Number(v.product_id), list)
  }
  const out: RetailProduct[] = []
  for (const product of products) {
    out.push(product)
    for (const v of byProduct.get(product.id) ?? []) {
      const spec = {
        pricingUnit: pricingUnitOf(v.pricing_unit),
        areaBilling: !['kg','bag','rft','rm'].includes(v.pricing_unit) && product.areaBilling,
        piecesPerBox: v.pieces_per_box,
        coveragePerBoxSqft: v.coverage_per_box == null ? null : n(v.coverage_per_box),
        sizeWidthFt: v.size_width_ft == null ? (v.length_mm == null ? product.sizeWidthFt : null) : n(v.size_width_ft),
        sizeHeightFt: v.size_height_ft == null ? (v.width_mm == null ? product.sizeHeightFt : null) : n(v.size_height_ft),
        areaRateSqft: v.area_rate_sqft == null ? null : n(v.area_rate_sqft),
        tileWidthMm: v.length_mm ?? product.tileWidthMm,
        tileHeightMm: v.width_mm ?? product.tileHeightMm,
      }
      out.push({
        ...product,
        id: product.id,
        variantId: Number(v.id),
        variantLabel: v.label,
        name: `${product.name} — ${v.label}`,
        hindiName: product.hindiName ? `${product.hindiName} ${v.label}` : null,
        aliases: [product.aliases, v.label].filter(Boolean).join(', '),
        finish: v.finish ?? product.finish,
        colour: v.colour ?? product.colour,
        thicknessMm: v.thickness_mm ?? product.thicknessMm,
        imageUrl: v.image_url ?? product.imageUrl,
        purchasePrice: n(v.purchase_price),
        sellingPrice: n(v.selling_price),
        rate: n(v.selling_price),
        ...spec,
        stockQty: n(v.stock_qty),
        minStock: n(v.min_stock),
      })
    }
  }
  return out
}

export async function getProduct(id: number): Promise<RetailProduct | null> {
  const rows = await query<ProductRow>(`${PRODUCT_SELECT} WHERE p.id = ? LIMIT 1`, [id])
  return rows[0] ? mapProductRow(rows[0]) : null
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const optionalText = (max: number) =>
  z.preprocess((v) => (v === '' || v == null ? null : v), z.string().trim().max(max).nullable())

const optionalNumber = (opts: { min?: number; max?: number; int?: boolean } = {}) =>
  z.preprocess((v) => {
    if (v === '' || v === null || v === undefined) return null
    const parsed = Number(v)
    return Number.isFinite(parsed) ? parsed : v
  }, (opts.int ? z.number().int() : z.number()).min(opts.min ?? 0).max(opts.max ?? 100_000_000).nullable())

const pricingUnitSchema = z.preprocess((v) => (typeof v === 'string' && isPricingUnit(v) ? v : 'piece'), z.enum(PRICING_UNITS))

export const productInputSchema = z.object({
  categoryId: z.coerce.number().int().positive('श्रेणी चुनें'),
  name: z.string().trim().min(2, 'प्रोडक्ट का नाम लिखें').max(150),
  hindiName: optionalText(150),
  aliases: optionalText(500),
  brand: optionalText(80),
  unit: optionalText(60),
  subcategory: optionalText(80),
  material: optionalText(60),
  colour: optionalText(60),
  finish: optionalText(60),
  thicknessMm: optionalNumber({ max: 5000, int: true }),
  purchasePrice: z.coerce.number().min(0, 'खरीद भाव 0 या ज़्यादा हो').max(100_000_000),
  sellingPrice: z.coerce.number().min(0, 'बिक्री भाव 0 या ज़्यादा हो').max(100_000_000),
  pricingUnit: pricingUnitSchema,
  piecesPerBox: optionalNumber({ min: 1, max: 100_000, int: true }),
  coveragePerBoxSqft: optionalNumber({ min: 0, max: 1_000_000 }),
  sizeWidthFt: optionalNumber({ min: 0.0001, max: 164 }).optional(),
  sizeHeightFt: optionalNumber({ min: 0.0001, max: 164 }).optional(),
  areaRateSqft: optionalNumber({ min: 0, max: 100_000_000 }).optional(),
  tileWidthMm: optionalNumber({ min: 0, max: 50_000, int: true }),
  tileHeightMm: optionalNumber({ min: 0, max: 50_000, int: true }),
  minStock: optionalNumber({ min: 0, max: 1_000_000_000 }),
  taxRatePct: z.coerce.number().min(0).max(100),
  stockQty: optionalNumber({ min: 0, max: 1_000_000_000 }),
  imageUrl: optionalText(500),
  textureUrl: optionalText(500),
  description: optionalText(2000),
  rewardPoints: optionalNumber({ max: 10_000_000, int: true }),
  schemeLabel: optionalText(80).optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  status: z.enum(['active', 'inactive']).default('active'),
})
export type ProductInput = z.infer<typeof productInputSchema>

export async function saveProduct(admin: Admin, id: number | null, input: ProductInput): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const category = await queryOne<{ id: number }>('SELECT id FROM product_categories WHERE id = ?', [input.categoryId])
  if (!category) return { ok: false, error: 'श्रेणी नहीं मिली' }

  const area = convertQuantity(1, input.pricingUnit, 'sqft', { ...input })
  if (input.areaRateSqft != null && !area.ok) return {ok:false,error:'वर्ग फुट के भाव के लिए पहले नाप और पैकिंग भरें'}
  const sellingPrice = input.areaRateSqft != null && area.ok ? Math.round(input.areaRateSqft * area.qty * 100) / 100 : input.sellingPrice
  const fields = {
    category_id: input.categoryId,
    name: input.name,
    hindi_name: input.hindiName,
    aliases: input.aliases,
    brand: input.brand,
    unit: input.unit,
    subcategory: input.subcategory,
    material: input.material,
    colour: input.colour,
    finish: input.finish,
    thickness_mm: input.thicknessMm,
    purchase_price: input.purchasePrice,
    selling_price: sellingPrice,
    pricing_unit: input.pricingUnit,
    pieces_per_box: input.piecesPerBox,
    coverage_per_box: input.coveragePerBoxSqft,
    tile_width_mm: input.sizeWidthFt === undefined ? input.tileWidthMm : input.sizeWidthFt == null ? null : Math.round(input.sizeWidthFt * MM_PER_FT),
    tile_height_mm: input.sizeHeightFt === undefined ? input.tileHeightMm : input.sizeHeightFt == null ? null : Math.round(input.sizeHeightFt * MM_PER_FT),
    min_stock: input.minStock ?? 0,
    tax_rate: input.taxRatePct,
    image_url: input.imageUrl,
    texture_url: input.textureUrl,
    description: input.description,
    reward_points: input.rewardPoints,
    status: input.status,
  }

  if (id) return withTransaction(async (conn) => {
    const existing = await queryOne<{ id: number; pricing_unit: string; stock_qty: number; pieces_per_box: number | null; coverage_per_box: number | null }>('SELECT id, pricing_unit, stock_qty, pieces_per_box, coverage_per_box FROM products WHERE id = ? FOR UPDATE', [id], conn)
    if (!existing) return { ok: false as const, error: 'प्रोडक्ट नहीं मिला' }
    // Inventory is stored in the current pricing unit. Never reinterpret posted stock.
    const changed = existing.pricing_unit !== input.pricingUnit || Number(existing.pieces_per_box ?? 0) !== Number(input.piecesPerBox ?? 0) || Number(existing.coverage_per_box ?? 0) !== Number(input.coveragePerBoxSqft ?? 0)
    if (changed && (Number(existing.stock_qty) !== 0 || await queryOne('SELECT id FROM inventory_movements WHERE product_id = ? AND variant_id IS NULL LIMIT 1', [id], conn))) return { ok: false as const, error: 'स्टॉक या पुराने लेनदेन वाले सामान की इकाई/पैकिंग सीधे नहीं बदल सकते। नई वैरिएंट बनाएं।' }
    const changes = { ...fields, ...(input.sizeWidthFt !== undefined ? {size_width_ft: input.sizeWidthFt} : {}), ...(input.sizeHeightFt !== undefined ? {size_height_ft: input.sizeHeightFt} : {}), ...(input.areaRateSqft !== undefined ? {area_rate_sqft: input.areaRateSqft} : {}), ...(input.schemeLabel !== undefined ? { scheme_label: input.schemeLabel } : {}), ...(input.displayOrder !== undefined ? { display_order: input.displayOrder } : {}) }
    const keys = Object.keys(changes)
    await execute(`UPDATE products SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(changes), id], conn)
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'product.update', entityType: 'product', entityId: id, summary: `Product updated: ${input.name}` }, conn)
    return { ok: true as const, id }
  })

  const openingStock = input.stockQty ?? 0
  const newId = await withTransaction(async (conn) => {
    const result = await execute(
      `INSERT INTO products (category_id, name, hindi_name, aliases, brand, unit, subcategory, material, colour, finish, thickness_mm, purchase_price, selling_price, pricing_unit, pieces_per_box, coverage_per_box, tile_width_mm, tile_height_mm, stock_qty, min_stock, tax_rate, image_url, texture_url, description, reward_points, status, scheme_label, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, (SELECT COALESCE(MAX(p.display_order), 0) + 1 FROM products p)))`,
      [fields.category_id, fields.name, fields.hindi_name, fields.aliases, fields.brand, fields.unit, fields.subcategory, fields.material, fields.colour, fields.finish, fields.thickness_mm, fields.purchase_price, fields.selling_price, fields.pricing_unit, fields.pieces_per_box, fields.coverage_per_box, fields.tile_width_mm, fields.tile_height_mm, openingStock, fields.min_stock, fields.tax_rate, fields.image_url, fields.texture_url, fields.description, fields.reward_points, fields.status, input.schemeLabel ?? null, input.displayOrder ?? null],
      conn,
    )
    const productId = Number(result.insertId)
    await execute('UPDATE products SET size_width_ft=?, size_height_ft=?, area_rate_sqft=? WHERE id=?', [input.sizeWidthFt ?? null, input.sizeHeightFt ?? null, input.areaRateSqft ?? null, productId], conn)
    if (openingStock > 0) {
      await execute(
        "INSERT INTO inventory_movements (product_id, movement_type, quantity, unit, reference_type, note, created_by_admin_id) VALUES (?, 'adjustment_in', ?, ?, 'opening', ?, ?)",
        [productId, openingStock, input.pricingUnit, 'ओपनिंग स्टॉक', admin.adminId],
        conn,
      )
    }
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'product.create', entityType: 'product', entityId: productId, summary: `Product created: ${input.name}` }, conn)
    return productId
  })
  return { ok: true, id: newId }
}

export async function listProductImages(productId: number): Promise<string[]> {
  const rows = await query<{ image_url: string }>('SELECT image_url FROM product_images WHERE product_id = ? ORDER BY display_order, id', [productId])
  return rows.map((r) => r.image_url)
}

/** Extra photos beside the main one. Only pictures uploaded to this shop are accepted. */
export async function saveProductImages(admin: Admin, productId: number, urls: unknown[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const clean = [...new Set(urls.map(String))]
  if (clean.length > 8) return { ok: false, error: 'ज़्यादा से ज़्यादा 8 फोटो' }
  if (clean.some((u) => !/^\/(api\/media\/[a-f0-9]{32}|images\/[\w./-]+)$/.test(u))) return { ok: false, error: 'फोटो ठीक नहीं है' }
  await withTransaction(async (conn) => {
    await execute('DELETE FROM product_images WHERE product_id = ?', [productId], conn)
    for (const [i, url] of clean.entries()) await execute('INSERT INTO product_images (product_id, image_url, display_order) VALUES (?, ?, ?)', [productId, url, i], conn)
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'product.images', entityType: 'product', entityId: productId, summary: `Product photos: ${clean.length}` }, conn)
  })
  return { ok: true, count: clean.length }
}

export const variantInputSchema = z.object({
  label: z.string().trim().min(1, 'वेरिएंट का नाम लिखें').max(120),
  lengthMm: optionalNumber({ max: 50_000, int: true }),
  widthMm: optionalNumber({ max: 50_000, int: true }),
  thicknessMm: optionalNumber({ max: 5000, int: true }),
  finish: optionalText(60),
  colour: optionalText(60),
  imageUrl: optionalText(500),
  purchasePrice: z.coerce.number().min(0).max(100_000_000),
  sellingPrice: z.coerce.number().min(0).max(100_000_000),
  pricingUnit: pricingUnitSchema,
  piecesPerBox: optionalNumber({ min: 1, max: 100_000, int: true }),
  coveragePerBoxSqft: optionalNumber({ min: 0, max: 1_000_000 }),
  sizeWidthFt: optionalNumber({ min: 0.0001, max: 164 }).optional(),
  sizeHeightFt: optionalNumber({ min: 0.0001, max: 164 }).optional(),
  areaRateSqft: optionalNumber({ min: 0, max: 100_000_000 }).optional(),
  minStock: optionalNumber({ min: 0, max: 1_000_000_000 }),
  stockQty: optionalNumber({ min: 0, max: 1_000_000_000 }),
  status: z.enum(['active', 'inactive']).default('active'),
})
export type VariantInput = z.infer<typeof variantInputSchema>

export async function saveVariant(admin: Admin, productId: number, variantId: number | null, input: VariantInput): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const vendor = await queryOne<{ id: number }>('SELECT id FROM products WHERE id = ?', [productId])
  if (!vendor) return { ok: false, error: 'प्रोडक्ट नहीं मिला' }
  const area = convertQuantity(1, input.pricingUnit, 'sqft', { ...input, tileWidthMm: input.lengthMm, tileHeightMm: input.widthMm })
  if (input.areaRateSqft != null && !area.ok) return {ok:false,error:'वर्ग फुट के भाव के लिए पहले नाप और पैकिंग भरें'}
  const sellingPrice = input.areaRateSqft != null && area.ok ? Math.round(input.areaRateSqft * area.qty * 100) / 100 : input.sellingPrice
  const values = [input.label, input.sizeWidthFt === undefined ? input.lengthMm : input.sizeWidthFt == null ? null : Math.round(input.sizeWidthFt * MM_PER_FT), input.sizeHeightFt === undefined ? input.widthMm : input.sizeHeightFt == null ? null : Math.round(input.sizeHeightFt * MM_PER_FT), input.thicknessMm, input.finish, input.colour, input.imageUrl, input.purchasePrice, sellingPrice, input.pricingUnit, input.piecesPerBox, input.coveragePerBoxSqft, input.minStock ?? 0, input.status]
  if (variantId) return withTransaction(async (conn) => {
    const existing = await queryOne<{ pricing_unit: string; stock_qty: number; pieces_per_box: number | null; coverage_per_box: number | null }>('SELECT pricing_unit, stock_qty, pieces_per_box, coverage_per_box FROM product_variants WHERE id = ? AND product_id = ? FOR UPDATE', [variantId, productId], conn)
    if (!existing) return { ok: false as const, error: 'वैरिएंट नहीं मिला' }
    const changed = existing.pricing_unit !== input.pricingUnit || Number(existing.pieces_per_box ?? 0) !== Number(input.piecesPerBox ?? 0) || Number(existing.coverage_per_box ?? 0) !== Number(input.coveragePerBoxSqft ?? 0)
    if (changed && (Number(existing.stock_qty) !== 0 || await queryOne('SELECT id FROM inventory_movements WHERE variant_id = ? LIMIT 1', [variantId], conn))) return { ok: false as const, error: 'पुराने स्टॉक की इकाई या पैकिंग नहीं बदल सकते। नई वैरिएंट बनाएं।' }
    const res = await execute(
      `UPDATE product_variants SET label = ?, length_mm = ?, width_mm = ?, thickness_mm = ?, finish = ?, colour = ?, image_url = ?, purchase_price = ?, selling_price = ?, pricing_unit = ?, pieces_per_box = ?, coverage_per_box = ?, min_stock = ?, status = ? WHERE id = ? AND product_id = ?`,
      [...values, variantId, productId], conn,
    )
    if (input.sizeWidthFt !== undefined) await execute('UPDATE product_variants SET size_width_ft=? WHERE id=?', [input.sizeWidthFt, variantId], conn)
    if (input.sizeHeightFt !== undefined) await execute('UPDATE product_variants SET size_height_ft=? WHERE id=?', [input.sizeHeightFt, variantId], conn)
    if (input.areaRateSqft !== undefined) await execute('UPDATE product_variants SET area_rate_sqft=? WHERE id=?', [input.areaRateSqft, variantId], conn)
    if (res.affectedRows === 0) return { ok: false as const, error: 'वेरिएंट नहीं मिला' }
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'variant.update', entityType: 'product_variant', entityId: variantId, summary: `Variant updated: ${input.label}` }, conn)
    return { ok: true as const, id: variantId }
  })
  const opening = input.stockQty ?? 0
  const newId = await withTransaction(async (conn) => {
    const result = await execute(
      `INSERT INTO product_variants (product_id, label, length_mm, width_mm, thickness_mm, finish, colour, image_url, purchase_price, selling_price, pricing_unit, pieces_per_box, coverage_per_box, stock_qty, min_stock, status, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(v.display_order), 0) + 1 FROM product_variants v WHERE v.product_id = ?))`,
      [productId, values[0], values[1], values[2], values[3], values[4], values[5], values[6], values[7], values[8], values[9], values[10], values[11], opening, values[12], values[13], productId],
      conn,
    )
    const id = Number(result.insertId)
    await execute('UPDATE product_variants SET size_width_ft=?, size_height_ft=?, area_rate_sqft=? WHERE id=?', [input.sizeWidthFt ?? null, input.sizeHeightFt ?? null, input.areaRateSqft ?? null, id], conn)
    if (opening > 0) {
      await execute(
        "INSERT INTO inventory_movements (product_id, variant_id, movement_type, quantity, unit, reference_type, note, created_by_admin_id) VALUES (?, ?, 'adjustment_in', ?, ?, 'opening', ?, ?)",
        [productId, id, opening, input.pricingUnit, 'वेरिएंट ओपनिंग स्टॉक', admin.adminId],
        conn,
      )
    }
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'variant.create', entityType: 'product_variant', entityId: id, summary: `Variant created: ${input.label}` }, conn)
    return id
  })
  return { ok: true, id: newId }
}

export const categoryInputSchema = z.object({
  name: z.string().trim().min(2, 'श्रेणी का नाम लिखें').max(80),
  slug: z.preprocess(v=>typeof v==='string'&&v.trim()?v.trim().toLowerCase():undefined,z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60).optional()),
  hindiName: optionalText(80),
  imageUrl: optionalText(500),
  displayOrder: z.coerce.number().int().min(0).max(100_000).default(0),
  status: z.enum(['active', 'inactive']).default('active'),
})

function slugifyCategory(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 36) || 'category'
}

export async function saveCategory(admin: Admin, id: number | null, input: z.infer<typeof categoryInputSchema>): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  if (input.slug && await queryOne('SELECT id FROM product_categories WHERE slug = ? AND (? IS NULL OR id <> ?) LIMIT 1',[input.slug,id,id])) return { ok:false,error:'यह श्रेणी कोड पहले से मौजूद है' }
  if (id) {
    const res = await execute('UPDATE product_categories SET name = ?, hindi_name = ?, image_url = ?, display_order = ?, status = ?, slug = COALESCE(?, slug) WHERE id = ?', [input.name, input.hindiName, input.imageUrl, input.displayOrder, input.status, input.slug??null, id])
    if (res.affectedRows === 0) return { ok: false, error: 'श्रेणी नहीं मिली' }
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'category.update', entityType: 'product_category', entityId: id, summary: `Category updated: ${input.name}` })
    return { ok: true, id }
  }
  let slug = input.slug ?? slugifyCategory(input.name)
  for (let i = 2; i < 100; i++) {
    const exists = await queryOne<{ id: number }>('SELECT id FROM product_categories WHERE slug = ?', [slug])
    if (!exists) break
    slug = `${slugifyCategory(input.name).slice(0, 30)}-${i}`
  }
  const res = await execute("INSERT INTO product_categories (slug, name, hindi_name, image_url, display_order, status) VALUES (?, ?, ?, ?, ?, ?)", [slug, input.name, input.hindiName, input.imageUrl, input.displayOrder, input.status])
  await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'category.create', entityType: 'product_category', entityId: Number(res.insertId), summary: `Category created: ${input.name}` })
  return { ok: true, id: Number(res.insertId) }
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

export const stockInputSchema = z.object({
  productId: z.coerce.number().int().positive(),
  variantId: z.preprocess((v) => (v === '' || v == null || v === '0' ? null : Number(v)), z.number().int().positive().nullable()),
  quantity: z.coerce.number().min(0).max(10_000_000),
  unit: z.string().refine(isPricingUnit, 'यूनिट ठीक नहीं').optional(),
  mode: z.enum(['add', 'set', 'remove']).default('add'),
  note: optionalText(255),
  idempotencyKey: z.string().trim().min(8).max(80).nullish(),
}).refine((v) => v.mode === 'set' || v.quantity > 0, { path: ['quantity'], message: 'जोड़ने या घटाने की मात्रा 0 से ज़्यादा हो' })

async function loadStockTarget(conn: Conn, productId: number, variantId: number | null, lock = false) {
  if (variantId) {
    const rows = await query<Record<string, unknown>>(
      `SELECT v.id, v.label, v.stock_qty, v.pricing_unit, v.pieces_per_box, v.coverage_per_box, COALESCE(v.size_width_ft,IF(v.length_mm IS NULL,p.size_width_ft,NULL)) AS size_width_ft, COALESCE(v.size_height_ft,IF(v.width_mm IS NULL,p.size_height_ft,NULL)) AS size_height_ft, COALESCE(v.length_mm, p.tile_width_mm) AS tile_width_mm, COALESCE(v.width_mm, p.tile_height_mm) AS tile_height_mm, p.name
       FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND v.product_id = ? LIMIT 1 ${lock ? 'FOR UPDATE' : ''}`,
      [variantId, productId],
      conn,
    )
    return rows[0] ?? null
  }
  const rows = await query<Record<string, unknown>>(
    `SELECT p.id, NULL AS label, p.stock_qty, p.pricing_unit, p.pieces_per_box, p.coverage_per_box, p.size_width_ft,p.size_height_ft,p.tile_width_mm, p.tile_height_mm, p.name FROM products p WHERE p.id = ? LIMIT 1 ${lock ? 'FOR UPDATE' : ''}`,
    [productId],
    conn,
  )
  return rows[0] ?? null
}

export async function adjustStock(
  admin: Admin,
  input: z.infer<typeof stockInputSchema>,
): Promise<{ ok: true; newStock: number; movementId: number } | { ok: false; error: string }> {
  return withTransaction(async (conn) => {
    const target = await loadStockTarget(conn, input.productId, input.variantId, true)
    if (!target) return { ok: false as const, error: 'प्रोडक्ट नहीं मिला' }
    if (input.idempotencyKey) {
      const posted = await queryOne<{ id: number }>('SELECT id FROM inventory_movements WHERE idempotency_key = ?', [input.idempotencyKey], conn)
      if (posted) return { ok: true as const, newStock: Number(target.stock_qty) || 0, movementId: Number(posted.id) }
    }
    const pricingUnit = pricingUnitOf(target.pricing_unit)
    let quantity = input.quantity
    if (quantity !== 0 && input.unit && input.unit !== pricingUnit) {
      const converted = convertQuantity(quantity, input.unit, pricingUnit, {
        pricingUnit,
        piecesPerBox: target.pieces_per_box as number | null,
        coveragePerBoxSqft: target.coverage_per_box == null ? null : Number(target.coverage_per_box),
        sizeWidthFt: target.size_width_ft == null ? null : Number(target.size_width_ft),
        sizeHeightFt: target.size_height_ft == null ? null : Number(target.size_height_ft),
        tileWidthMm: target.tile_width_mm as number | null,
        tileHeightMm: target.tile_height_mm as number | null,
      })
      if (!converted.ok) return { ok: false as const, error: `${converted.reason} — स्टॉक ${pricingUnit} में जोड़ें` }
      quantity = converted.qty
    }
    const current = Number(target.stock_qty) || 0
    const next = input.mode === 'set' ? quantity : input.mode === 'add' ? current + quantity : current - quantity
    if (!Number.isFinite(next) || next < 0) return { ok: false as const, error: `स्टॉक में ${current.toFixed(2)} ${pricingUnit} है — इतना कम नहीं कर सकते` }
    const delta = input.mode === 'set' ? next - current : input.mode === 'remove' ? -quantity : quantity
    if (Math.abs(delta) < 1e-9) return { ok: false as const, error: 'स्टॉक में कोई बदलाव नहीं' }
    if(delta<0){const error=await checkUnassignedReduction(conn,input.productId,input.variantId,next);if(error)return {ok:false as const,error}}
    if (input.variantId) await execute('UPDATE product_variants SET stock_qty = ? WHERE id = ?', [next, input.variantId], conn)
    else await execute('UPDATE products SET stock_qty = ? WHERE id = ?', [next, input.productId], conn)

    const type = delta > 0 ? (input.mode === 'set' ? 'adjustment_in' : 'purchase_in') : input.mode === 'set' ? 'adjustment_out' : 'adjustment_out'
    const movement = await execute(
      `INSERT INTO inventory_movements (product_id, variant_id, movement_type, quantity, unit, reference_type, note, created_by_admin_id, idempotency_key) VALUES (?, ?, ?, ?, ?, 'manual', ?, ?, ?)`,
      [input.productId, input.variantId, type, Math.abs(delta), pricingUnit, input.note ?? (input.mode === 'set' ? 'स्टॉक ठीक किया' : input.mode === 'add' ? 'नया स्टॉक आया' : 'स्टॉक घटाया'), admin.adminId, input.idempotencyKey ?? null],
      conn,
    )
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'stock.adjust', entityType: 'product', entityId: input.productId, summary: `Stock ${current} → ${next} ${pricingUnit}`, metadata: { variantId: input.variantId, mode: input.mode } }, conn)
    return { ok: true as const, newStock: next, movementId: Number(movement.insertId) }
  })
}

export interface InventoryRow {
  productId: number
  variantId: number | null
  name: string
  variantLabel: string | null
  categoryName: string | null
  pricingUnit: PricingUnit
  stockQty: number
  minStock: number
  imageUrl: string | null
  status: 'out' | 'low' | 'ok'
}

export function stockStatus(stockQty: number, minStock: number): InventoryRow['status'] {
  if (stockQty <= 0) return 'out'
  if (minStock > 0 && stockQty <= minStock) return 'low'
  return 'ok'
}

export async function listInventory(): Promise<InventoryRow[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT p.id, p.name, p.stock_qty, p.min_stock, p.pricing_unit, p.image_url, c.name AS category_name,
       (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id AND v.status = 'active') AS variant_count
     FROM products p LEFT JOIN product_categories c ON c.id = p.category_id WHERE p.status = 'active' ORDER BY c.display_order, p.name`,
  )
  const out: InventoryRow[] = []
  for (const r of rows) {
    const variantCount = Number(r.variant_count) || 0
    if (variantCount > 0) {
      const variants = await listVariants(Number(r.id))
      for (const v of variants.filter((x) => x.status === 'active')) {
        out.push({
          productId: Number(r.id),
          variantId: v.id,
          name: String(r.name),
          variantLabel: v.label,
          categoryName: (r.category_name as string | null) ?? null,
          pricingUnit: v.pricingUnit,
          stockQty: v.stockQty,
          minStock: v.minStock,
          imageUrl: v.imageUrl ?? (r.image_url as string | null),
          status: stockStatus(v.stockQty, v.minStock),
        })
      }
    } else {
      const stock = Number(r.stock_qty) || 0
      const min = Number(r.min_stock) || 0
      out.push({
        productId: Number(r.id),
        variantId: null,
        name: String(r.name),
        variantLabel: null,
        categoryName: (r.category_name as string | null) ?? null,
        pricingUnit: pricingUnitOf(r.pricing_unit),
        stockQty: stock,
        minStock: min,
        imageUrl: (r.image_url as string | null) ?? null,
        status: stockStatus(stock, min),
      })
    }
  }
  return out
}

export interface StockMovement {
  id: number
  productId: number
  variantId: number | null
  productName: string
  movementType: string
  quantity: number
  unit: string
  referenceType: string | null
  referenceId: number | null
  note: string | null
  adminName: string | null
  createdAt: string
}

const MOVEMENT_LABELS: Record<string, string> = {
  purchase_in: 'स्टॉक आया',
  sale_out: 'बिक गया',
  sale_return: 'वापसी',
  adjustment_in: 'स्टॉक बढ़ा',
  adjustment_out: 'स्टॉक घटा',
  cancellation_return: 'बिल रद्द — स्टॉक वापस',
}
export const movementLabel = (type: string) => MOVEMENT_LABELS[type] ?? type

export async function listStockMovements(productId?: number, limit = 60): Promise<StockMovement[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT m.id, m.product_id, m.variant_id, m.movement_type, m.quantity, m.unit, m.reference_type, m.reference_id, m.note, m.created_at, p.name AS product_name, v.label AS variant_label, a.name AS admin_name
     FROM inventory_movements m JOIN products p ON p.id = m.product_id LEFT JOIN product_variants v ON v.id = m.variant_id LEFT JOIN admins a ON a.id = m.created_by_admin_id
     ${productId ? 'WHERE m.product_id = ?' : ''} ORDER BY m.id DESC LIMIT ?`,
    productId ? [productId, limit] : [limit],
  )
  return rows.map((r) => ({
    id: Number(r.id),
    productId: Number(r.product_id),
    variantId: r.variant_id == null ? null : Number(r.variant_id),
    productName: `${String(r.product_name)}${r.variant_label ? ` — ${String(r.variant_label)}` : ''}`,
    movementType: String(r.movement_type),
    quantity: Number(r.quantity) || 0,
    unit: String(r.unit),
    referenceType: (r.reference_type as string | null) ?? null,
    referenceId: r.reference_id == null ? null : Number(r.reference_id),
    note: (r.note as string | null) ?? null,
    adminName: (r.admin_name as string | null) ?? null,
    createdAt: String(r.created_at),
  }))
}
