import Image from 'next/image'
import Link from 'next/link'
import type { AdminFeature } from '@/lib/admin-features'

export function FeatureCard({ feature, size = 'md' }: { feature: AdminFeature; size?: 'md' | 'lg' }) {
  return (
    <Link
      href={feature.href}
      className="group flex min-h-[148px] flex-col items-center justify-between gap-2 rounded-[24px] border border-lux-line bg-lux-card p-3 text-center shadow-[0_10px_24px_-20px_rgba(28,32,84,0.5)] transition-all hover:-translate-y-0.5 hover:border-lux-violet/30 active:scale-[0.98] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet"
    >
      <span className="relative flex aspect-square w-full max-w-[112px] items-center justify-center overflow-hidden rounded-[18px] bg-lux-canvas">
        <Image
          src={feature.image}
          alt=""
          fill
          sizes={size === 'lg' ? '140px' : '112px'}
          className="object-contain p-1 transition-transform duration-300 group-hover:scale-105"
        />
      </span>
      <span className="text-balance text-[17px] font-extrabold leading-tight text-lux-ink">{feature.label}</span>
    </Link>
  )
}
