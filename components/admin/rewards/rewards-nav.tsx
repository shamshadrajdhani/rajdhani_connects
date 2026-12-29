import Link from 'next/link'
import { getAdminAlerts } from '@/lib/server/admin-rewards'
import { REWARD_SECTIONS, rewardHref } from '@/lib/admin-nav'
import { cn } from '@/lib/utils'

const HINDI: Record<string, string> = {
  overview: 'सब एक नज़र में', rules: 'इनाम के नियम', activities: 'बिक्री', 'points-tokens': 'पॉइंट', catalogue: 'सामान के पॉइंट',
  'cart-requests': 'कार्ट', gifts: 'गिफ्ट', redemptions: 'गिफ्ट माँगे', referrals: 'जोड़े लोग', offers: 'ऑफर',
  'app-content': 'ऐप की बातें', notifications: 'सूचना', reports: 'रिपोर्ट', configuration: 'सेटिंग',
}
export const rewardHindi = (slug: string) => HINDI[slug] ?? ''

const GROUPS = [
  { title: 'बिक्री और अनुरोध', slugs: ['activities', 'cart-requests', 'redemptions'] },
  { title: 'पॉइंट्स और स्कीम', slugs: ['points-tokens', 'rules', 'catalogue', 'offers', 'referrals'] },
  { title: 'गिफ्ट और इनाम', slugs: ['gifts'] },
  { title: 'पुराना हिसाब', slugs: ['reports'] },
  { title: 'सेटिंग', slugs: ['configuration', 'app-content', 'notifications'] },
]

/** Work waiting for the shop comes first, then every section as an icon tile. */
export async function RewardsNav({ current }: { current: string }) {
  const alerts = await getAdminAlerts().catch(() => ({ sales: 0, redemptions: 0, cartRequests: 0 }))
  const waiting: Record<string, number> = { activities: alerts.sales, redemptions: alerts.redemptions, 'cart-requests': alerts.cartRequests }
  const urgent = [
    { slug: 'activities', params: { status: 'submitted' }, text: 'बिक्री मंज़ूर करें' },
    { slug: 'redemptions', params: { status: 'new' }, text: 'गिफ्ट की माँग देखें' },
    { slug: 'cart-requests', params: undefined, text: 'कार्ट की माँग देखें' },
  ].filter((u) => waiting[u.slug] > 0)
  return (
    <div className="flex flex-col gap-4">
      {current === 'overview' && urgent.length > 0 ? (
        <section aria-label="पहले यह करें" className="grid gap-3 sm:grid-cols-3">
          {urgent.map((u) => (
            <Link key={u.slug} href={rewardHref(u.slug, u.params)} className="flex min-h-24 items-center gap-4 rounded-[24px] bg-lux-ink p-4 text-white focus-visible:outline-4 focus-visible:outline-lux-violet">
              <span className="text-[38px] font-extrabold leading-none tabular-nums text-lux-gold-bright">{waiting[u.slug]}</span>
              <span className="text-[17px] font-bold leading-snug">{u.text}</span>
            </Link>
          ))}
        </section>
      ) : null}
      {current === 'overview' ? (
        <nav aria-label="इनाम के हिस्से" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {GROUPS.map((g) => (
            <section key={g.title} className="flex flex-col gap-3 rounded-[24px] border border-lux-line bg-lux-card p-4">
              <h2 className="text-[18px] font-extrabold tracking-tight text-lux-ink">{g.title}</h2>
              <div className="flex flex-wrap gap-2">
                {g.slugs.map((slug) => {
                  const s = REWARD_SECTIONS.find((x) => x.slug === slug)
                  if (!s) return null
                  return (
                    <Link key={slug} href={rewardHref(slug)} className="relative inline-flex min-h-12 items-center gap-2 rounded-2xl border border-lux-line bg-lux-canvas px-3 text-[15px] font-bold text-lux-ink hover:border-lux-gold focus-visible:outline-4 focus-visible:outline-lux-violet">
                      <s.icon className="size-5 text-lux-gold" aria-hidden="true" />
                      {HINDI[slug]}
                      {waiting[slug] ? <span className="min-w-6 rounded-full bg-lux-rose px-1.5 py-0.5 text-center text-[12px] font-bold tabular-nums text-white">{waiting[slug]}</span> : null}
                    </Link>
                  )
                })}
              </div>
            </section>
          ))}
        </nav>
      ) : (
      <nav aria-label="इनाम के हिस्से" className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3">
        {REWARD_SECTIONS.map((s) => {
          const active = s.slug === current
          return (
            <Link key={s.slug} href={rewardHref(s.slug)} aria-current={active ? 'page' : undefined} className={cn('relative flex min-h-[92px] w-full min-w-[104px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[22px] border p-2 text-center focus-visible:outline-4 focus-visible:outline-lux-violet', active ? 'border-lux-ink bg-lux-ink text-white' : 'border-lux-line bg-lux-card text-lux-ink hover:border-lux-gold', current !== 'overview' && 'w-auto')}>
              <s.icon className={cn('size-7', active ? 'text-lux-gold-bright' : 'text-lux-gold')} aria-hidden="true" />
              <span className="text-[14px] font-bold leading-tight">{HINDI[s.slug]}</span>
              <span className={cn('text-[11px] leading-none', active ? 'text-white/70' : 'text-lux-muted')}>{s.label}</span>
              {waiting[s.slug] ? <span className="absolute right-1.5 top-1.5 min-w-6 rounded-full bg-lux-rose px-1.5 py-0.5 text-[12px] font-bold tabular-nums text-white">{waiting[s.slug]}</span> : null}
            </Link>
          )
        })}
      </nav>
      )}
    </div>
  )
}
