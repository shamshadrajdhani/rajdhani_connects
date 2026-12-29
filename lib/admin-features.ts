export interface AdminFeature {
  key: string
  href: string
  label: string
  image: string
}

export const FEATURES = {
  newBill: { key: 'newBill', href: '/admin/billing', label: 'नया बिल', image: '/images/admin/new-bill.webp' },
  bills: { key: 'bills', href: '/admin/bills', label: 'पुराने बिल', image: '/images/admin/bills.webp' },
  products: { key: 'products', href: '/admin/products', label: 'सामान', image: '/images/admin/products.webp' },
  stock: { key: 'stock', href: '/admin/inventory', label: 'स्टॉक', image: '/images/admin/stock.webp' },
  customers: { key: 'customers', href: '/admin/customers', label: 'ग्राहक', image: '/images/admin/customers.webp' },
  payments: { key: 'payments', href: '/admin/accounts', label: 'पैसे मिले', image: '/images/admin/payment.webp' },
  accounts: { key: 'accounts', href: '/admin/accounts', label: 'खाते', image: '/images/admin/payment.webp' },
  reports: { key: 'reports', href: '/admin/reports', label: 'रिपोर्ट', image: '/images/admin/reports.webp' },
  estimator: { key: 'estimator', href: '/admin/estimator', label: 'मकान का हिसाब', image: '/images/admin/house.webp' },
  rewards: { key: 'rewards', href: '/admin/rewards-engine', label: 'इनाम', image: '/images/admin/rewards.webp' },
  settings: { key: 'settings', href: '/admin/settings', label: 'सेटिंग', image: '/images/admin/settings.webp' },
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
  { title: 'रोज के काम', items: [FEATURES.newBill, FEATURES.bills, FEATURES.products, FEATURES.stock] },
  { title: 'पैसे का हिसाब', items: [FEATURES.customers, FEATURES.accounts, FEATURES.reports] },
  { title: 'अन्य काम', items: [FEATURES.estimator, FEATURES.rewards, FEATURES.settings] },
]
