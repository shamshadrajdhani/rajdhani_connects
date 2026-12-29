'use client'

import { Delete } from 'lucide-react'

export function applyKey(value: string, key: string): string {
  if (key === 'back') return value.slice(0, -1)
  if (key === '.') return value.includes('.') ? value : `${value || '0'}.`
  const next = value === '0' ? key : value + key
  return next.replace('.', '').length > 9 || /\.\d{4}/.test(next) ? value : next
}

/** Large calculator keys. The value stays text so "2." and "2.50" can be typed. */
export function NumberPad({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map((key) => (
        <button key={key} type="button" onClick={() => onChange(applyKey(value, key))} aria-label={key === 'back' ? 'मिटाएं' : key} className="flex min-h-14 items-center justify-center rounded-2xl border border-lux-line bg-lux-card text-[24px] font-extrabold tabular-nums text-lux-ink active:scale-[0.97] active:bg-lux-gold-soft">
          {key === 'back' ? <Delete className="size-6" aria-hidden="true" /> : key}
        </button>
      ))}
    </div>
  )
}
