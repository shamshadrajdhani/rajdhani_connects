import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const inputCls =
  'h-14 w-full rounded-2xl border border-lux-line bg-lux-card px-4 text-[16px] font-semibold text-lux-ink outline-none placeholder:font-normal placeholder:text-lux-muted/70 focus:border-lux-violet focus:ring-4 focus:ring-lux-violet/15'
export const textareaCls =
  'min-h-24 w-full rounded-2xl border border-lux-line bg-lux-card px-4 py-3 text-[16px] font-medium text-lux-ink outline-none placeholder:text-lux-muted/70 focus:border-lux-violet focus:ring-4 focus:ring-lux-violet/15'
export const selectCls = inputCls + ' appearance-none pr-10'
export const labelCls = 'text-[14px] font-bold text-lux-ink'
export const hintCls = 'text-[12px] leading-snug text-lux-muted'
export const primaryBtn =
  'inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lux-ink px-6 text-[16px] font-bold text-white transition-transform hover:bg-lux-ink/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet'
export const goldBtn =
  'inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lux-gold-bright px-6 text-[16px] font-bold text-lux-ink transition-transform hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet'
export const secondaryBtn =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-lux-line bg-lux-card px-5 text-[15px] font-bold text-lux-ink transition-colors hover:bg-lux-gold-soft disabled:cursor-not-allowed disabled:opacity-50'
export const dangerBtn =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-lux-rose/30 bg-lux-rose-soft px-5 text-[15px] font-bold text-lux-rose transition-colors hover:bg-lux-rose hover:text-white disabled:opacity-50'

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className={labelCls}>{label}</span>
      {children}
      {hint ? <span className={hintCls}>{hint}</span> : null}
    </label>
  )
}

export function SectionCard({ id, title, subtitle, children, action, className }: { id?: string; title?: string; subtitle?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn('min-w-0 scroll-mt-24 rounded-[28px] border border-lux-line bg-lux-card p-4 shadow-[0_1px_2px_rgba(24,24,27,0.04)] sm:p-5', className)}>
      {title ? (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[18px] font-extrabold tracking-tight text-lux-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[13px] text-lux-muted">{subtitle}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  )
}
