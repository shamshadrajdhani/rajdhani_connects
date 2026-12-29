const IST_OFFSET_MS = 330 * 60 * 1000

/** MySQL DATETIME strings arrive as UTC wall time ("2026-12-29 10:15:00"). */
function parseUtc(value: string | Date): Date | null {
  if (value instanceof Date) return value
  if (!value) return null
  const text = String(value).trim()
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ? `${text.replace(' ', 'T')}Z` : text
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

function shift(value: string | Date): Date | null {
  const date = parseUtc(value)
  return date ? new Date(date.getTime() + IST_OFFSET_MS) : null
}

const months = ['जन', 'फर', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्तू', 'नव', 'दिस']
const pad = (n: number) => String(n).padStart(2, '0')

/** 29 दिस 2026 (IST). */
export function formatIstDate(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = shift(value)
  if (!d) return '—'
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** 29 दिस 2026, 3:45 अपराह्न (IST). */
export function formatIstDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = shift(value)
  if (!d) return '—'
  const hours24 = d.getUTCHours()
  const suffix = hours24 < 12 ? 'पूर्वाह्न' : 'अपराह्न'
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${formatIstDate(value)}, ${hours12}:${pad(d.getUTCMinutes())} ${suffix}`
}

/** 2026-12-29 for date inputs in the shop's IST calendar. */
export function istDateInput(value: string | Date | null | undefined): string {
  if (!value) return ''
  const d = shift(value)
  if (!d) return ''
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
