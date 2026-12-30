import { requireAdmin } from '@/lib/server/auth'
import { notFound } from 'next/navigation'
import { RewardsNav, rewardHindi } from '@/components/admin/rewards/rewards-nav'
import { OverviewTab } from '@/components/admin/rewards/overview-tab'
import { RulesTab } from '@/components/admin/rewards/rules-tab'
import { ActivitiesTab } from '@/components/admin/rewards/activities-tab'
import { PointsTab } from '@/components/admin/rewards/points-tab'
import { GiftsTab } from '@/components/admin/rewards/gifts-tab'
import { CatalogueTab } from '@/components/admin/rewards/catalogue-tab'
import { CartRequestsTab } from '@/components/admin/rewards/cart-requests-tab'
import { RedemptionsTab } from '@/components/admin/rewards/redemptions-tab'
import { OffersTab } from '@/components/admin/rewards/offers-tab'
import { ReferralsTab } from '@/components/admin/rewards/referrals-tab'
import { AppContentTab } from '@/components/admin/rewards/app-content-tab'
import { NotificationsTab } from '@/components/admin/rewards/notifications-tab'
import { ReportsTab } from '@/components/admin/rewards/reports-tab'
import { findRewardSection } from '@/lib/admin-nav'

export default async function RewardsSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  await requireAdmin()
  const [{ section: slug }, sp] = await Promise.all([params, searchParams])
  const section = findRewardSection(slug)
  if (!section) notFound()

  const isOverview = section.slug === 'overview'

  return (
    <>
      <header>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">{isOverview ? 'ठेकेदारों के इनाम' : rewardHindi(section.slug)}</h1>
        <p className="mt-1 text-[14px] text-lux-muted">{isOverview ? 'Rewards Engine' : section.label}</p>
      </header>
      <RewardsNav current={section.slug} />

      {/* Presentation only: bigger touch targets around the existing, unchanged reward tools. */}
      <div className="flex min-w-0 flex-col gap-6 [&_a[aria-current]]:min-h-12 [&_button]:min-h-12 [&_button]:text-[15px] [&_input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file])]:min-h-12 [&_nav_a]:inline-flex [&_nav_a]:min-h-12 [&_nav_a]:items-center [&_select]:min-h-12 [&_td]:py-3.5 [&_td]:text-[15px]">
      {section.slug === 'overview' && <OverviewTab />}
      {section.slug === 'rules' && <RulesTab />}
      {section.slug === 'activities' && <ActivitiesTab status={sp.status} q={sp.q} />}
      {section.slug === 'points-tokens' && <PointsTab />}
      {section.slug === 'catalogue' && <CatalogueTab />}
      {section.slug === 'cart-requests' && <CartRequestsTab status={sp.status} />}
      {section.slug === 'gifts' && <GiftsTab />}
      {section.slug === 'redemptions' && <RedemptionsTab status={sp.status} />}
      {section.slug === 'referrals' && <ReferralsTab />}
      {section.slug === 'offers' && <OffersTab />}
      {section.slug === 'app-content' && <AppContentTab section="content" />}
      {section.slug === 'notifications' && <NotificationsTab />}
      {section.slug === 'reports' && <ReportsTab report={sp.report} />}
      {section.slug === 'configuration' && <AppContentTab section="configuration" />}
      </div>
    </>
  )
}
