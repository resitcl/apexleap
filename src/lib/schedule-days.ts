/**
 * `schedules.day_of_week` usa 0=Dom … 6=Sáb (igual que `Date#getDay` y `weekdayInTimeZone`).
 * La plantilla Excel documenta 1=Lun … 7=Dom, así que el 7 se traduce a 0; el 0 también se acepta.
 */
export function parseDayOfWeekList(v: unknown): { days: number[]; invalid: string[] } {
  const days: number[] = []
  const invalid: string[] = []
  if (v === null || v === undefined) return { days, invalid }

  for (const token of String(v).split(',')) {
    const t = token.trim()
    if (!t) continue
    const n = Number(t)
    if (!Number.isInteger(n) || n < 0 || n > 7) {
      invalid.push(t)
      continue
    }
    const day = n === 7 ? 0 : n
    if (!days.includes(day)) days.push(day)
  }
  return { days, invalid }
}
