import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/server/auth'
import { FEATURE_GROUPS } from '@/lib/admin-features'
import { FeatureCard } from '@/components/admin/retail/feature-card'

export const metadata: Metadata = { title: 'सारे काम – Rajdhani Connects' }

export default async function AllFeaturesPage() {
  await requireAdmin()
  return (
    <div className="flex flex-col gap-7">
      <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">सारे काम</h1>
      {FEATURE_GROUPS.map((group) => (
        <section key={group.title} aria-labelledby={`group-${group.title}`} className="flex flex-col gap-3">
          <h2 id={`group-${group.title}`} className="text-[19px] font-extrabold text-lux-ink">{group.title}</h2>
          <div className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {group.items.map((feature) => (
              <FeatureCard key={feature.key} feature={feature} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
