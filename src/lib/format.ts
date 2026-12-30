import { cycleUnit, daysBetweenYmd, parseYmd } from '@/lib/billing-utils'

/**
 * Pesos chilenos para mostrar en pantalla: $1.234.567 y -$1.234.567.
 * El signo va siempre antes del peso; `$${n.toLocaleString()}` escribía "$-883.000".
 */
export function formatMoney(value: number | string | null | undefined): string {
  const n = Math.round(Number(value ?? 0)) || 0
  return `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('es-CL')}`
}

/** Precio de un plan con su ciclo: "$120.000 / trimestre" o "$15.000 · pago único". */
export function formatPlanPrice(price: number | string | null | undefined, cycle: string | null | undefined): string {
  const unit = cycleUnit(cycle)
  if (!unit) return formatMoney(price)
  return `${formatMoney(price)} ${cycle === 'single' ? '·' : '/'} ${unit}`
}

/** Cantidad con su palabra: «1 pago vencido», «5 pagos vencidos». */
export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('es-CL')} ${n === 1 ? one : many}`
}

/** Fecha sin hora (AAAA-MM-DD): «31 dic», o «31 de diciembre» con `month: 'long'`. */
export function formatDay(ymd: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return parseYmd(ymd).toLocaleDateString('es-CL', options)
}

/** Qué tan atrás quedó un día: «hoy», «ayer», «hace 3 días» o «el 12 ago». */
export function dayAgo(ymd: string, today: string): string {
  const days = daysBetweenYmd(ymd, today)
  if (days <= 0) return 'hoy'
  if (days === 1) return 'ayer'
  return days < 30 ? `hace ${days} días` : `el ${formatDay(ymd)}`
}
