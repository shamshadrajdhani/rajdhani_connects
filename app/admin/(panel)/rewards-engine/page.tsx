import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { getAdminAlerts } from '@/lib/server/admin-rewards'
import { REWARD_GROUPS, REWARD_SECTIONS, rewardHref } from '@/lib/admin-nav'
import { rewardHindi } from '@/components/admin/rewards/rewards-nav'

export const metadata = { title: 'इनाम — Rajdhani Admin' }

export default async function RewardsEngineIndex({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { tab, ...rest } = await searchParams
  if (tab) {
    const section = REWARD_SECTIONS.find((s) => s.legacyTab === tab) ?? REWARD_SECTIONS[0]
    redirect(rewardHref(section.slug, rest))
  }

  const alerts = await getAdminAlerts().catch(() => ({ sales: 0, redemptions: 0, cartRequests: 0 }))
  const waiting: Record<string, number> = { activities: alerts.sales, redemptions: alerts.redemptions, 'cart-requests': alerts.cartRequests }
  const urgent = [
    { slug: 'activities', params: { status: 'submitted' }, text: 'बिक्री मंज़ूर करें' },
    { slug: 'redemptions', params: { status: 'new' }, text: 'गिफ्ट की माँग देखें' },
    { slug: 'cart-requests', params: undefined, text: 'कार्ट की माँग देखें' },
  ].filter((u) => waiting[u.slug] > 0)

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-lux-gold">इनाम · Rewards</p>
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">ठेकेदारों के इनाम</h1>
        <p className="mt-1 text-[15px] leading-relaxed text-lux-muted">कौन सा काम करना है? नीचे से चुनें।</p>
      </header>

      {urgent.length > 0 ? (
        <section aria-labelledby="urgent-title" className="flex flex-col gap-3">
          <h2 id="urgent-title" className="text-[18px] font-extrabold text-lux-ink">पहले यह करें</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {urgent.map((u) => (
              <Link key={u.slug} href={rewardHref(u.slug, u.params)} className="flex min-h-20 items-center gap-4 rounded-[24px] bg-lux-ink p-4 text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet">
                <span className="text-[36px] font-extrabold leading-none tabular-nums text-lux-gold-bright">{waiting[u.slug]}</span>
                <span className="flex-1 text-[17px] font-bold leading-snug">{u.text}</span>
                <ChevronRight className="size-5 text-white/70" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label="इनाम के हिस्से" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REWARD_GROUPS.map((group) => {
          const pending = group.slugs.reduce((sum, s) => sum + (waiting[s] ?? 0), 0)
          return (
            <article key={group.key} className="flex flex-col overflow-hidden rounded-[26px] border border-lux-line bg-lux-card">
              <Link href={rewardHref(group.slugs[0])} className="group flex items-center gap-4 p-4 focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-lux-violet">
                <span className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-lux-canvas">
                  <Image src={group.image} alt="" fill sizes="80px" className="object-cover transition-transform duration-300 group-hover:scale-105" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[19px] font-extrabold text-lux-ink">
                    {group.title}
                    {pending > 0 ? <span className="rounded-full bg-lux-rose px-2 py-0.5 text-[12px] font-bold tabular-nums text-white">{pending}</span> : null}
                  </span>
                  <span className="mt-0.5 block text-[14px] leading-snug text-lux-muted">{group.hint}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-lux-muted" aria-hidden="true" />
              </Link>
              <ul className="flex flex-wrap gap-2 border-t border-lux-line px-4 py-3">
                {group.slugs.map((slug) => (
                  <li key={slug}>
                    <Link href={rewardHref(slug)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lux-canvas px-3.5 text-[14px] font-bold text-lux-ink hover:bg-lux-gold-soft focus-visible:outline-4 focus-visible:outline-lux-violet">
                      {rewardHindi(slug)}
                      {waiting[slug] ? <span className="tabular-nums text-lux-rose">{waiting[slug]}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </section>
    </div>
  )
}
