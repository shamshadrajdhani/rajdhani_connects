import type { ReportQuestion } from '@/lib/voice/commands'
import { getCustomer } from './customers'
import { listInventory } from './retail-products'
import { getAccountsReport, getSalesReport } from './retail-reports'
import type { ReportPeriod } from './retail-settings'

const PERIOD_HI: Record<ReportPeriod, string> = { today: 'आज', week: 'इस हफ्ते', month: 'इस महीने', year: 'इस साल' }
const rupees = (paise: number) => `${Math.round(paise / 100).toLocaleString('en-IN')} रुपये`

/** One short spoken sentence per question, from the same figures the report pages show. */
export async function answerShopQuestion(question: ReportQuestion, period: ReportPeriod): Promise<{ say: string; href: string }> {
  if (question === 'low_stock') {
    const rows = (await listInventory()).filter((r) => r.status !== 'ok')
    const out = rows.filter((r) => r.status === 'out')
    if (rows.length === 0) return { say: 'सब सामान है, कुछ कम नहीं', href: '/admin/inventory' }
    return { say: `${out.length} सामान खत्म और ${rows.length - out.length} कम है। ${rows.slice(0, 3).map((r) => r.name).join(', ')}`, href: '/admin/inventory?filter=low' }
  }
  if (question === 'outstanding') {
    const report = await getAccountsReport()
    const top = report.debtors[0]
    return { say: report.outstandingPaise > 0 ? `कुल ${rupees(report.outstandingPaise)} लेना बाकी है।${top ? ` सबसे ज़्यादा ${top.name} से, ${rupees(top.outstandingPaise)}` : ''}` : 'किसी से कुछ लेना बाकी नहीं', href: '/admin/accounts' }
  }
  const report = await getSalesReport(period)
  const when = PERIOD_HI[period]
  const href = `/admin/reports?period=${period}`
  if (question === 'received') return { say: `${when} ${rupees(report.receivedPaise)} मिले`, href }
  if (question === 'profit') return { say: report.estimatedProfitPaise == null ? 'मुनाफ़ा पता नहीं, क्योंकि हर सामान का खरीद भाव नहीं भरा है' : `${when} करीब ${rupees(report.estimatedProfitPaise)} मुनाफ़ा हुआ`, href }
  if (question === 'top_product') {
    const top = report.topProducts[0]
    return { say: top ? `${when} सबसे ज़्यादा ${top.name} बिका, ${rupees(top.amountPaise)} का` : `${when} कुछ नहीं बिका`, href }
  }
  return { say: `${when} ${report.invoiceCount} बिल बने, ${rupees(report.salesPaise)} की बिक्री हुई`, href }
}

export async function answerCustomerBalance(customerId: number): Promise<{ say: string; href: string } | null> {
  const customer = await getCustomer(customerId)
  if (!customer) return null
  return { say: customer.outstandingPaise > 0 ? `${customer.name} से ${rupees(customer.outstandingPaise)} लेना बाकी है` : `${customer.name} का कुछ बाकी नहीं`, href: `/admin/customers/${customerId}` }
}
