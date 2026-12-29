import { cycleUnit } from '@/lib/billing-utils'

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
