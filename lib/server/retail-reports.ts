import { toPaise } from '@/lib/retail/money'
import { listInvoices, type InvoiceListItem } from './billing'
import { listCustomers, listPayments, type CustomerPaymentRow } from './customers'
import { listInventory, type InventoryRow } from './retail-products'
import { istPeriodRange, istToday, type ReportPeriod } from './retail-settings'
import { query, queryOne } from './db'

export interface ShopSummary {
  today: string
  todaySalesPaise: number
  todayReceivedPaise: number
  todayInvoiceCount: number
  monthSalesPaise: number
  monthReceivedPaise: number
  outstandingPaise: number
  customerCount: number
  lowStockCount: number
  outOfStockCount: number
  lowStockItems: InventoryRow[]
  recentInvoices: InvoiceListItem[]
}

async function sumSales(startUtc: string, endUtc: string) {
  const row = await queryOne<{ cnt: number; total: number | string | null }>(
    "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount), 0) AS total FROM invoices WHERE status = 'final' AND created_at >= ? AND created_at < ?",
    [startUtc, endUtc],
  )
  return { count: Number(row?.cnt) || 0, totalPaise: toPaise(row?.total ?? 0) - (await sumReturns(startUtc, endUtc)) }
}

/** Goods returned in the period, valued as on their credit notes. Cancelled bills already count as zero. */
async function sumReturns(startUtc: string, endUtc: string) {
  const row = await queryOne<{ total: number | string | null }>(
    "SELECT COALESCE(SUM(r.total_amount), 0) AS total FROM invoice_returns r JOIN invoices i ON i.id = r.invoice_id WHERE i.status = 'final' AND r.created_at >= ? AND r.created_at < ?",
    [startUtc, endUtc],
  )
  return toPaise(row?.total ?? 0)
}

async function sumReceived(startDate: string, endDate: string) {
  const row = await queryOne<{ total: number | string | null }>("SELECT COALESCE(SUM(amount), 0) AS total FROM invoice_payments WHERE method <> 'advance' AND paid_on >= ? AND paid_on <= ?", [startDate, endDate])
  return toPaise(row?.total ?? 0)
}

export async function getShopSummary(): Promise<ShopSummary> {
  const today = istToday()
  const todayRange = istPeriodRange('today')
  const monthRange = istPeriodRange('month')
  const [todaySales, monthSales, todayReceived, monthReceived, outstandingRow, customerRow, inventory, recentInvoices] = await Promise.all([
    sumSales(todayRange.start, todayRange.end),
    sumSales(monthRange.start, monthRange.end),
    sumReceived(todayRange.startDate, todayRange.endDate),
    sumReceived(monthRange.startDate, monthRange.endDate),
    queryOne<{ total: number | string | null }>("SELECT COALESCE(SUM(balance_amount), 0) AS total FROM invoices WHERE status = 'final'"),
    queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM customers WHERE status = 'active'"),
    listInventory(),
    listInvoices({ limit: 5, status: 'final' }),
  ])
  const lowStockItems = inventory.filter((i) => i.status !== 'ok')
  return {
    today,
    todaySalesPaise: todaySales.totalPaise,
    todayInvoiceCount: todaySales.count,
    todayReceivedPaise: todayReceived,
    monthSalesPaise: monthSales.totalPaise,
    monthReceivedPaise: monthReceived,
    outstandingPaise: toPaise(outstandingRow?.total ?? 0),
    customerCount: Number(customerRow?.cnt) || 0,
    lowStockCount: lowStockItems.filter((i) => i.status === 'low').length,
    outOfStockCount: lowStockItems.filter((i) => i.status === 'out').length,
    lowStockItems: lowStockItems.slice(0, 8),
    recentInvoices,
  }
}

export interface TopProductRow {
  name: string
  unit: string
  quantity: number
  amountPaise: number
}
export interface CategorySaleRow {
  category: string
  amountPaise: number
}
export interface MethodRow {
  method: string
  amountPaise: number
}

export interface SalesReport {
  period: ReportPeriod
  startDate: string
  endDate: string
  /** Net of returns. */
  salesPaise: number
  returnsPaise: number
  invoiceCount: number
  subtotalPaise: number
  discountPaise: number
  taxPaise: number
  receivedPaise: number
  averageBillPaise: number
  estimatedProfitPaise: number | null
  cancelledCount: number
  cancelledAmountPaise: number
  topProducts: TopProductRow[]
  categorySales: CategorySaleRow[]
  methodBreakdown: MethodRow[]
}

export async function getSalesReport(period: ReportPeriod): Promise<SalesReport> {
  const range = istPeriodRange(period)
  const [returnsPaise, totals, profitRow, topRows, categoryRows, methodRows, received, cancelled] = await Promise.all([
    sumReturns(range.start, range.end),
    queryOne<Record<string, unknown>>(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(subtotal), 0) AS subtotal, COALESCE(SUM(discount_amount), 0) AS discount, COALESCE(SUM(tax_amount), 0) AS tax, COALESCE(SUM(total_amount), 0) AS total FROM invoices WHERE status = 'final' AND created_at >= ? AND created_at < ?",
      [range.start, range.end],
    ),
    queryOne<{ profit: number | string | null; costed_lines: number | string | null }>(
      `SELECT SUM(net_profit) AS profit, CASE WHEN COUNT(*) > 0 AND SUM(missing_cost) = 0 THEN COUNT(*) ELSE 0 END AS costed_lines FROM (
        SELECT ii.line_amount * (i.subtotal - i.discount_amount) / NULLIF(i.subtotal,0) - ii.cost_rate * ii.pricing_qty AS net_profit,
          IF(ii.cost_rate IS NULL OR ii.cost_rate <= 0,1,0) AS missing_cost
        FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id WHERE i.status='final' AND i.created_at >= ? AND i.created_at < ?
        UNION ALL
        SELECT -(ii.line_amount * (i.subtotal - i.discount_amount) / NULLIF(i.subtotal,0) / NULLIF(ii.pricing_qty,0) - ii.cost_rate) * ri.pricing_qty,
          IF(ii.cost_rate IS NULL OR ii.cost_rate <= 0,1,0)
        FROM invoice_return_items ri JOIN invoice_returns r ON r.id=ri.return_id JOIN invoice_items ii ON ii.id=ri.invoice_item_id JOIN invoices i ON i.id=r.invoice_id
        WHERE i.status='final' AND r.created_at >= ? AND r.created_at < ?
      ) profit_movements`,
      [range.start, range.end, range.start, range.end],
    ),
    query<Record<string, unknown>>(
      `SELECT MAX(product_name) AS product_name, pricing_unit AS unit, SUM(qty) AS qty, SUM(amount) AS amount FROM (
        SELECT ii.product_id, ii.variant_id, ii.product_name, ii.pricing_unit, ii.pricing_qty AS qty,
          ROUND(ii.line_amount * (i.subtotal-i.discount_amount) / NULLIF(i.subtotal,0) * (1 + ii.tax_rate/100),2) AS amount
        FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id WHERE i.status='final' AND i.created_at >= ? AND i.created_at < ?
        UNION ALL
        SELECT ii.product_id, ii.variant_id, ii.product_name, ii.pricing_unit, -ri.pricing_qty, -ri.amount
        FROM invoice_return_items ri JOIN invoice_returns r ON ri.return_id=r.id JOIN invoice_items ii ON ii.id=ri.invoice_item_id JOIN invoices i ON i.id=r.invoice_id
        WHERE i.status='final' AND r.created_at >= ? AND r.created_at < ?
      ) movements GROUP BY product_id, variant_id, pricing_unit, CASE WHEN product_id IS NULL THEN product_name ELSE '' END ORDER BY amount DESC LIMIT 6`,
      [range.start, range.end, range.start, range.end],
    ),
    query<Record<string, unknown>>(
      `SELECT COALESCE(NULLIF(category_name,''),'अन्य') AS category, SUM(amount) AS amount FROM (
        SELECT ii.category_name, ROUND(ii.line_amount * (i.subtotal-i.discount_amount) / NULLIF(i.subtotal,0) * (1+ii.tax_rate/100),2) AS amount
        FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id WHERE i.status='final' AND i.created_at >= ? AND i.created_at < ?
        UNION ALL
        SELECT ii.category_name,-ri.amount FROM invoice_return_items ri JOIN invoice_returns r ON r.id=ri.return_id JOIN invoice_items ii ON ii.id=ri.invoice_item_id JOIN invoices i ON i.id=r.invoice_id
        WHERE i.status='final' AND r.created_at >= ? AND r.created_at < ?
      ) movements GROUP BY category ORDER BY amount DESC LIMIT 8`,
      [range.start, range.end, range.start, range.end],
    ),
    query<Record<string, unknown>>(
      "SELECT method, SUM(amount) AS amount FROM invoice_payments WHERE method <> 'advance' AND paid_on >= ? AND paid_on <= ? GROUP BY method ORDER BY amount DESC",
      [range.startDate, range.endDate],
    ),
    sumReceived(range.startDate, range.endDate),
    queryOne<{ cnt: number; total: number | string | null }>(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount), 0) AS total FROM invoices WHERE status = 'cancelled' AND cancelled_at >= ? AND cancelled_at < ?",
      [range.start, range.end],
    ),
  ])
  const invoiceCount = Number(totals?.cnt) || 0
  const money = (key: string) => toPaise(Number(totals?.[key]) || 0)
  const salesPaise = money('total') - returnsPaise
  const costedLines = Number(profitRow?.costed_lines) || 0
  return {
    period,
    startDate: range.startDate,
    endDate: range.endDate,
    salesPaise,
    returnsPaise,
    invoiceCount,
    subtotalPaise: money('subtotal'),
    discountPaise: money('discount'),
    taxPaise: money('tax'),
    receivedPaise: received,
    averageBillPaise: invoiceCount > 0 ? Math.round(salesPaise / invoiceCount) : 0,
    estimatedProfitPaise: costedLines > 0 ? toPaise(Number(profitRow?.profit) || 0) : null,
    cancelledCount: Number(cancelled?.cnt) || 0,
    cancelledAmountPaise: toPaise(cancelled?.total ?? 0),
    topProducts: topRows.map((r) => ({ name: String(r.product_name), unit: String(r.unit), quantity: Number(r.qty) || 0, amountPaise: toPaise(Number(r.amount) || 0) })),
    categorySales: categoryRows.map((r) => ({ category: String(r.category), amountPaise: toPaise(Number(r.amount) || 0) })),
    methodBreakdown: methodRows.map((r) => ({ method: String(r.method), amountPaise: toPaise(Number(r.amount) || 0) })),
  }
}

export interface AccountsReport {
  outstandingPaise: number
  todayReceivedPaise: number
  monthReceivedPaise: number
  monthSalesPaise: number
  debtors: { id: number; name: string; mobile: string | null; outstandingPaise: number; invoiceCount: number }[]
  recentPayments: CustomerPaymentRow[]
}

export async function getAccountsReport(): Promise<AccountsReport> {
  const todayRange = istPeriodRange('today')
  const monthRange = istPeriodRange('month')
  const [customers, recentPayments, todayReceived, monthReceived, monthSales, outstandingRow] = await Promise.all([
    listCustomers(),
    listPayments({ limit: 25 }),
    sumReceived(todayRange.startDate, todayRange.endDate),
    sumReceived(monthRange.startDate, monthRange.endDate),
    sumSales(monthRange.start, monthRange.end),
    queryOne<{ total: number | string | null }>("SELECT COALESCE(SUM(balance_amount), 0) AS total FROM invoices WHERE status = 'final'"),
  ])
  return {
    outstandingPaise: toPaise(outstandingRow?.total ?? 0),
    todayReceivedPaise: todayReceived,
    monthReceivedPaise: monthReceived,
    monthSalesPaise: monthSales.totalPaise,
    debtors: customers
      .filter((c) => c.outstandingPaise > 0)
      .sort((a, b) => b.outstandingPaise - a.outstandingPaise)
      .map((c) => ({ id: c.id, name: c.name, mobile: c.mobile, outstandingPaise: c.outstandingPaise, invoiceCount: c.invoiceCount })),
    recentPayments,
  }
}
