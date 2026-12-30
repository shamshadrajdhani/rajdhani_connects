export interface AdminFeature {
  key: string
  href: string
  label: string
  image: string
}

export const FEATURES = {
  newBill: { key: 'newBill', href: '/admin/billing', label: 'नया बिल', image: '/images/admin/new-bill.png' },
  bills: { key: 'bills', href: '/admin/bills', label: 'पुराने बिल', image: '/images/admin/bills.png' },
  products: { key: 'products', href: '/admin/products', label: 'सामान', image: '/images/admin/products.png' },
  stock: { key: 'stock', href: '/admin/inventory', label: 'स्टॉक', image: '/images/admin/stock.png' },
  customers: { key: 'customers', href: '/admin/customers', label: 'ग्राहक', image: '/images/admin/customers.png' },
  payments: { key: 'payments', href: '/admin/accounts', label: 'पैसे मिले', image: '/images/admin/payment.png' },
  accounts: { key: 'accounts', href: '/admin/accounts', label: 'खाते', image: '/images/admin/payment.png' },
  reports: { key: 'reports', href: '/admin/reports', label: 'रिपोर्ट', image: '/images/admin/reports.png' },
  estimator: { key: 'estimator', href: '/admin/estimator', label: 'मकान का हिसाब', image: '/images/admin/house.png' },
  rewards: { key: 'rewards', href: '/admin/rewards-engine', label: 'इनाम', image: '/images/admin/rewards.png' },
  management: { key: 'management', href: '/admin/management', label: 'खरीद और गल्ला', image: '/images/admin/stock.png' },
  settings: { key: 'settings', href: '/admin/settings', label: 'सेटिंग', image: '/images/admin/settings.png' },
} satisfies Record<string, AdminFeature>

export const HOME_FEATURES: AdminFeature[] = [
  FEATURES.products,
  FEATURES.payments,
  FEATURES.estimator,
  FEATURES.stock,
  FEATURES.bills,
  FEATURES.customers,
]

export const FEATURE_GROUPS: { title: string; items: AdminFeature[] }[] = [
  { title: 'रोज के काम', items: [FEATURES.newBill, FEATURES.bills, FEATURES.products, FEATURES.stock, FEATURES.management] },
  { title: 'पैसे का हिसाब', items: [FEATURES.customers, FEATURES.accounts, FEATURES.reports] },
  { title: 'अन्य काम', items: [FEATURES.estimator, FEATURES.rewards, FEATURES.settings] },
]
