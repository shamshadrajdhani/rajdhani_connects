import { DEFAULT_ESTIMATE_CONFIG, type EstimateConfig } from '@/lib/retail/estimate'
import { execute, query, withTransaction } from './db'

export interface RetailSettings {
  shopName: string
  shopAddress: string
  shopPhone: string
  shopGstin: string
  shopLogoUrl: string
  invoiceFooter: string
  taxEnabled: boolean
  defaultLoadingCharge: number
  defaultTaxRatePct: number
  estimate: EstimateConfig
}

const DEFAULTS: RetailSettings = {
  shopName: 'Rajdhani Connects',
  shopAddress: '',
  shopPhone: '',
  shopGstin: '',
  shopLogoUrl: '',
  invoiceFooter: 'धन्यवाद! फिर से पधारें।',
  taxEnabled: false,
  defaultLoadingCharge: 0,
  defaultTaxRatePct: 0,
  estimate: DEFAULT_ESTIMATE_CONFIG,
}

type Row = { setting_key: string; setting_value: string | null }
const num = (value: string | undefined, fallback: number) => {
  const n = Number(value)
  return Number.isFinite(n) && value !== undefined && value !== '' ? n : fallback
}

export async function getRetailSettings(): Promise<RetailSettings> {
  const rows = await query<Row>('SELECT setting_key, setting_value FROM retail_settings')
  const map = new Map(rows.map((r) => [r.setting_key, r.setting_value ?? '']))
  const d = DEFAULTS
  return {
    shopName: map.get('shop_name') || d.shopName,
    shopAddress: map.get('shop_address') ?? d.shopAddress,
    shopPhone: map.get('shop_phone') ?? d.shopPhone,
    shopGstin: map.get('shop_gstin') ?? d.shopGstin,
    shopLogoUrl: map.get('shop_logo_url') ?? d.shopLogoUrl,
    invoiceFooter: map.get('invoice_footer') ?? d.invoiceFooter,
    taxEnabled: map.get('tax_enabled') === '1',
    defaultLoadingCharge: num(map.get('default_loading_charge'), 0),
    defaultTaxRatePct: num(map.get('default_tax_rate'), d.defaultTaxRatePct),
    estimate: {
      wastagePct: num(map.get('default_wastage'), d.estimate.wastagePct),
      adhesiveBagCoverageSqft: num(map.get('adhesive_bag_coverage_sqft'), d.estimate.adhesiveBagCoverageSqft),
      adhesiveBedMm: num(map.get('adhesive_bed_mm'), d.estimate.adhesiveBedMm),
      adhesiveBagKg: num(map.get('adhesive_bag_kg'), d.estimate.adhesiveBagKg),
      adhesiveProductId: num(map.get('adhesive_product_id'), 0) || null,
      groutKgPerSqft: num(map.get('grout_kg_per_sqft'), d.estimate.groutKgPerSqft),
      groutJointMm: num(map.get('grout_joint_mm'), d.estimate.groutJointMm),
      groutDensity: num(map.get('grout_density'), d.estimate.groutDensity),
      groutPackKg: num(map.get('grout_pack_kg'), d.estimate.groutPackKg) || 1,
      groutProductId: num(map.get('grout_product_id'), 0) || null,
    },
  }
}

const SETTING_KEYS: Record<string, string> = {
  shopName: 'shop_name',
  shopAddress: 'shop_address',
  shopPhone: 'shop_phone',
  shopGstin: 'shop_gstin',
  shopLogoUrl: 'shop_logo_url',
  invoiceFooter: 'invoice_footer',
  taxEnabled: 'tax_enabled',
  defaultLoadingCharge: 'default_loading_charge',
  defaultTaxRatePct: 'default_tax_rate',
  wastagePct: 'default_wastage',
  adhesiveBagCoverageSqft: 'adhesive_bag_coverage_sqft',
  adhesiveBedMm: 'adhesive_bed_mm',
  adhesiveBagKg: 'adhesive_bag_kg',
  adhesiveProductId: 'adhesive_product_id',
  groutKgPerSqft: 'grout_kg_per_sqft',
  groutJointMm: 'grout_joint_mm',
  groutDensity: 'grout_density',
  groutPackKg: 'grout_pack_kg',
  groutProductId: 'grout_product_id',
}

export async function saveRetailSettings(patch: Record<string, string | number | boolean | null | undefined>) {
  const numericBounds: Record<string, [number, number]> = {
    defaultLoadingCharge: [0,1000000], defaultTaxRatePct: [0,100], wastagePct: [0,30], adhesiveBagCoverageSqft: [0.01,100000],
    adhesiveBedMm: [0.01,100], adhesiveBagKg: [0.01,1000], groutKgPerSqft: [0,100],
    groutJointMm: [0,100], groutDensity: [0.01,100], groutPackKg: [0.01,1000],
  }
  const entries: [string, string][] = []
  for (const [key, value] of Object.entries(patch)) {
    const settingKey = SETTING_KEYS[key]
    if (!settingKey || value === undefined) continue
    const bounds = numericBounds[key]
    if (bounds && (value === null || value === '' || typeof value === 'boolean' || !Number.isFinite(Number(value)) || Number(value) < bounds[0] || Number(value) > bounds[1])) throw new Error(`Invalid setting: ${key}`)
    if (key === 'taxEnabled' && typeof value !== 'boolean' && value !== 0 && value !== 1 && value !== '0' && value !== '1') throw new Error('Invalid tax setting')
    if (key.endsWith('ProductId') && value !== null && value !== '' && (!Number.isSafeInteger(Number(value)) || Number(value) < 0)) throw new Error(`Invalid product: ${key}`)
    if (key === 'shopName' && (typeof value !== 'string' || !value.trim())) throw new Error('Shop name is required')
    entries.push([settingKey, value === null ? '' : typeof value === 'boolean' ? (value ? '1' : '0') : String(value).slice(0, 2000)])
  }
  await withTransaction(async (conn) => {
    for (const [settingKey, value] of entries) {
      await execute('INSERT INTO retail_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [settingKey, value], conn)
    }
  })
  return entries.length
}

// ---------------------------------------------------------------------------
// Indian shop day (IST, UTC+5:30) helpers. MySQL sessions run in UTC.
// ---------------------------------------------------------------------------

const IST_OFFSET_MS = 330 * 60 * 1000

function istWallClock(now: Date): Date {
  return new Date(now.getTime() + IST_OFFSET_MS)
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

/** YYYY-MM-DD in the shop's IST calendar. */
export function istToday(now: Date = new Date()): string {
  const w = istWallClock(now)
  return `${w.getUTCFullYear()}-${pad2(w.getUTCMonth() + 1)}-${pad2(w.getUTCDate())}`
}

function istMidnightUtc(istDate: string): Date {
  const [y, m, d] = istDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - IST_OFFSET_MS)
}

function mysqlUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`
}

export function addDaysToIstDate(istDate: string, days: number): string {
  const [y, m, d] = istDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
}

export type ReportPeriod = 'today' | 'week' | 'month' | 'year'

/** [start, end) UTC datetime strings for a period in IST. */
export function istPeriodRange(period: ReportPeriod, now: Date = new Date()): { start: string; end: string; startDate: string; endDate: string } {
  const today = istToday(now)
  let startDate = today
  if (period === 'week') startDate = addDaysToIstDate(today, -6)
  else if (period === 'month') startDate = `${today.slice(0, 8)}01`
  else if (period === 'year') startDate = `${today.slice(0, 4)}-01-01`
  const endDate = addDaysToIstDate(today, 1)
  return { start: mysqlUtc(istMidnightUtc(startDate)), end: mysqlUtc(istMidnightUtc(endDate)), startDate, endDate: today }
}
