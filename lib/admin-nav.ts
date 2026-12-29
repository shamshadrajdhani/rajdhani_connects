import {
  BarChart3,
  Bell,
  ClipboardList,
  Coins,
  Gift,
  LayoutGrid,
  Megaphone,
  Package,
  PackageCheck,
  ScrollText,
  Settings2,
  ShoppingCart,
  Smartphone,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'

export const REWARDS_BASE = '/admin/rewards-engine'

export type RewardSection = {
  slug: string
  label: string
  description: string
  icon: LucideIcon
  legacyTab: string
}

export const REWARD_SECTIONS: RewardSection[] = [
  { slug: 'overview', label: 'Overview', legacyTab: 'overview', icon: LayoutGrid, description: 'Manage reward rules, points, tokens, gifts, and contractor reward programmes.' },
  { slug: 'rules', label: 'Reward Rules', legacyTab: 'rules', icon: ScrollText, description: 'Define how contractors earn points and tokens from referred sales.' },
  { slug: 'activities', label: 'Sales', legacyTab: 'activities', icon: ClipboardList, description: 'Add, approve, and review contractor referred sales.' },
  { slug: 'points-tokens', label: 'Points & Tokens', legacyTab: 'points', icon: Coins, description: 'Contractor balances, manual adjustments, and the reward ledger.' },
  { slug: 'catalogue', label: 'Product Rewards', legacyTab: 'catalogue', icon: Package, description: 'Which shop products contractors see in their app and the points each one earns. Prices and stock are managed in Products.' },
  { slug: 'cart-requests', label: 'Cart Requests', legacyTab: 'cart-requests', icon: ShoppingCart, description: 'Products contractors added to their cart and sent to the store.' },
  { slug: 'gifts', label: 'Gift Catalogue', legacyTab: 'gifts', icon: Gift, description: 'Gifts contractors can claim with their points and tokens.' },
  { slug: 'redemptions', label: 'Redemption Requests', legacyTab: 'redemptions', icon: PackageCheck, description: 'Process gift claims from request through to handover.' },
  { slug: 'referrals', label: 'Referrals', legacyTab: 'referrals', icon: UserPlus, description: 'Set how many points contractors get for referring others, and see who referred whom.' },
  { slug: 'offers', label: 'Offers & Schemes', legacyTab: 'offers', icon: Megaphone, description: 'Time-bound promotions and reward schemes for contractors.' },
  { slug: 'app-content', label: 'App Content Control', legacyTab: 'content', icon: Smartphone, description: 'Banners, announcements, and content shown in the contractor app.' },
  { slug: 'notifications', label: 'Notifications', legacyTab: 'notifications', icon: Bell, description: 'Send broadcasts and review notifications delivered to contractors.' },
  { slug: 'reports', label: 'Reports & History', legacyTab: 'reports', icon: BarChart3, description: 'Exportable history of rewards, claims, and contractor activity.' },
  { slug: 'configuration', label: 'Configuration', legacyTab: 'configuration', icon: Settings2, description: 'Programme-wide settings for the rewards engine.' },
]

export type RewardGroup = { key: string; title: string; hint: string; image: string; slugs: string[] }

export const REWARD_GROUPS: RewardGroup[] = [
  { key: 'sales', title: 'बिक्री और नियम', hint: 'ठेकेदारों की बिक्री मंज़ूर करें, इनाम के नियम बदलें', image: '/images/admin/sell.webp', slugs: ['activities', 'rules', 'overview'] },
  { key: 'points', title: 'पॉइंट और लोग', hint: 'पॉइंट का हिसाब और किसने किसे जोड़ा', image: '/images/admin/rewards.webp', slugs: ['points-tokens', 'referrals'] },
  { key: 'gifts', title: 'गिफ्ट और कार्ट', hint: 'गिफ्ट की माँग, कार्ट और सामान के पॉइंट', image: '/images/admin/products.webp', slugs: ['redemptions', 'gifts', 'cart-requests', 'catalogue'] },
  { key: 'offers', title: 'ऑफर और सूचना', hint: 'ऑफर, ऐप की बातें और सूचना भेजें', image: '/images/admin/customers.webp', slugs: ['offers', 'notifications', 'app-content'] },
  { key: 'reports', title: 'रिपोर्ट और सेटिंग', hint: 'पुराना हिसाब और इनाम की सेटिंग', image: '/images/admin/reports.webp', slugs: ['reports', 'configuration'] },
]

export const findRewardGroup = (slug: string) => REWARD_GROUPS.find((g) => g.slugs.includes(slug))

export const rewardHref = (slug: string, params?: Record<string, string | undefined>) => {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) if (v) qs.set(k, v)
  const s = qs.toString()
  return `${REWARDS_BASE}/${slug}${s ? `?${s}` : ''}`
}

export const findRewardSection = (slug: string) => REWARD_SECTIONS.find((s) => s.slug === slug)
