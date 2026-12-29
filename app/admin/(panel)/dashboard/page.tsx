import { requireAdmin } from '@/lib/server/auth'
import { getAdminAlerts, getAppContent } from '@/lib/server/admin-rewards'
import { listCustomers } from '@/lib/server/customers'
import { fromPaise } from '@/lib/retail/money'
import { ShopHome } from '@/components/admin/retail/shop-home'
import { listSellableProducts } from '@/lib/server/retail-products'
import { getShopSummary } from '@/lib/server/retail-reports'

export default async function AdminDashboardPage() {
  const [admin, summary, products, customers, alerts, content] = await Promise.all([
    requireAdmin(),
    getShopSummary(),
    listSellableProducts(),
    listCustomers(),
    getAdminAlerts().catch(() => ({ sales: 0, redemptions: 0, cartRequests: 0 })),
    getAppContent().catch(() => null),
  ])

  const pendingRewards = alerts.sales + alerts.redemptions + alerts.cartRequests

  return (
    <ShopHome
      adminName={admin.name}
      shopName={content?.brandName ?? 'Rajdhani Connects'}
      summary={{
        todaySales: fromPaise(summary.todaySalesPaise),
        todayReceived: fromPaise(summary.todayReceivedPaise),
        outstanding: fromPaise(summary.outstandingPaise),
        todayInvoiceCount: summary.todayInvoiceCount,
        lowStockCount: summary.lowStockCount,
        outOfStockCount: summary.outOfStockCount,
        pendingRewards,
      }}
      products={products}
      customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))}
      recentBills={summary.recentInvoices.map((invoice) => ({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        totalAmount: invoice.totalAmount,
        paymentStatus: invoice.paymentStatus,
      }))}
    />
  )
}
