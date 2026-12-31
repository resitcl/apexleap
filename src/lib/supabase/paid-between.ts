import { addDaysYmd, startOfDayInTimeZone } from '@/lib/billing-utils'

/**
 * Condición de PostgREST, para ir dentro de `.or(...)`: lo que se pagó entre dos días del club, los dos incluidos.
 * Cualquiera de los dos puede ir vacío.
 *
 * Es la misma regla de `paidDay`: el día es el de la zona del club, salvo lo guardado justo a la medianoche UTC, que
 * cuenta en ese día aunque en Chile todavía fuera el anterior.
 */
export function paidBetween(from: string, to: string, timeZone?: string | null): string {
  const start = (day: string) => startOfDayInTimeZone(day, timeZone).toISOString()
  const utcMidnight = (day: string) => `${day}T00:00:00.000Z`
  const next = to && addDaysYmd(to, 1)

  const between = [
    from && `paid_at.gte."${start(from)}"`,
    next && `paid_at.lt."${start(next)}"`,
    next && `paid_at.neq."${utcMidnight(next)}"`,
  ].filter(Boolean).join(',')
  return [from && `paid_at.eq."${utcMidnight(from)}"`, `and(${between})`].filter(Boolean).join(',')
}
