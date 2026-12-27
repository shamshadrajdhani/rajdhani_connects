export const CONTRACTOR_PROFESSIONS = [
  { value: 'plumber', label: 'Plumber' },
  { value: 'mistri', label: 'Mistri' },
  { value: 'painter', label: 'Painter' },
  { value: 'other', label: 'Other' },
] as const

export type ContractorProfession = (typeof CONTRACTOR_PROFESSIONS)[number]['value']

export const PROFESSION_VALUES = CONTRACTOR_PROFESSIONS.map((p) => p.value) as [ContractorProfession, ...ContractorProfession[]]

export function professionLabel(value: string | null | undefined) {
  return CONTRACTOR_PROFESSIONS.find((p) => p.value === value)?.label ?? null
}
