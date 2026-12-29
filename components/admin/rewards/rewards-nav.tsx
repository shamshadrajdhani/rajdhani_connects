import Link from 'next/link'
import { getAdminAlerts } from '@/lib/server/admin-rewards'
import { ChevronLeft } from 'lucide-react'
import { REWARDS_BASE, findRewardGroup, rewardHref } from '@/lib/admin-nav'
import { cn } from '@/lib/utils'

const HINDI: Record<string, string> = {
  overview: 'सब एक नज़र में', rules: 'इनाम के नियम', activities: 'बिक्री', 'points-tokens': 'पॉइंट', catalogue: 'सामान के पॉइंट',
  'cart-requests': 'कार्ट', gifts: 'गिफ्ट', redemptions: 'गिफ्ट माँगे', referrals: 'जोड़े लोग', offers: 'ऑफर',
  'app-content': 'ऐप की बातें', notifications: 'सूचना', reports: 'रिपोर्ट', configuration: 'सेटिंग',
}
export const rewardHindi = (slug: string) => HINDI[slug] ?? ''

/** Back to the rewards landing, then only the sibling sections of the current group. */
export async function RewardsNav({ current }: { current: string }) {
  const alerts = await getAdminAlerts().catch(() => ({ sales: 0, redemptions: 0, cartRequests: 0 }))
  const waiting: Record<string, number> = { activities: alerts.sales, redemptions: alerts.redemptions, 'cart-requests': alerts.cartRequests }
  const group = findRewardGroup(current)
  const siblings = group ? group.slugs : [current]
  return (
    <div className="flex flex-col gap-3">
      <Link href={REWARDS_BASE} className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-1 text-[15px] font-bold text-lux-violet hover:underline focus-visible:outline-4 focus-visible:outline-lux-violet">
        <ChevronLeft className="size-5" aria-hidden="true" /> सारे इनाम{group ? ` · ${group.title}` : ''}
      </Link>
      {siblings.length > 1 ? (
        <nav aria-label={group?.title ?? 'इनाम के हिस्से'} className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3">
          {siblings.map((slug) => {
            const active = slug === current
            return (
              <Link key={slug} href={rewardHref(slug)} aria-current={active ? 'page' : undefined} className={cn('inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-bold focus-visible:outline-4 focus-visible:outline-lux-violet', active ? 'border-lux-ink bg-lux-ink text-white' : 'border-lux-line bg-lux-card text-lux-ink hover:border-lux-gold')}>
                {HINDI[slug]}
                {waiting[slug] ? <span className="min-w-6 rounded-full bg-lux-rose px-1.5 py-0.5 text-center text-[12px] font-bold tabular-nums text-white">{waiting[slug]}</span> : null}
              </Link>
            )
          })}
        </nav>
      ) : null}
    </div>
  )
}
