import { formatDay } from '@/lib/format'

/** `AAAA-MM` corrido en meses: `shiftMonth('2026-01', -1)` es `2025-12`. */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number)
  const date = new Date(year, number - 1 + by, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function isMonth(value: string | undefined): value is string {
  return !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/** «diciembre». Con año, «diciembre de 2026». */
export function monthName(month: string, withYear = false): string {
  return formatDay(`${month}-01`, { month: 'long', ...(withYear && { year: 'numeric' }) })
}
