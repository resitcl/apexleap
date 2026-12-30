import { DEFAULT_TIME_ZONE, nowInTimeZone, ymdFromDate } from '@/lib/billing-utils'

/** Lo que cada club le paga a ApexLeap. Los planes de los clubes, que pagan sus alumnos, son otra cosa. */
export type SaasPlan = { id: string; name: string; price_monthly: number; price_annual: number }

export type SaasSubscription = {
  status: string
  billing_cycle: string
  current_period_end: string | null
  trial_ends_at: string | null
  saas_plans: SaasPlan | null
}

type StatusView = { label: string; variant: 'success' | 'info' | 'destructive' | 'secondary' }

const STATUSES: Record<string, StatusView> = {
  trialing: { label: 'En prueba', variant: 'info' },
  active: { label: 'Al día', variant: 'success' },
  past_due: { label: 'Atrasado', variant: 'destructive' },
  paused: { label: 'En pausa', variant: 'secondary' },
  cancelled: { label: 'Cancelado', variant: 'secondary' },
}

export const SAAS_STATUS_OPTIONS = Object.entries(STATUSES).map(([value, { label }]) => ({ value, label }))

/** El estado se cambia a mano en la ficha del club: ninguna fecha lo mueve sola. */
export function saasStatus(status: string): StatusView {
  return STATUSES[status] ?? { label: status, variant: 'secondary' }
}

/** Día en que marca el calendario de Chile un instante guardado, como AAAA-MM-DD. */
export function chileDay(iso: string): string {
  return ymdFromDate(nowInTimeZone(DEFAULT_TIME_ZONE, new Date(iso)))
}

/** Último día de la prueba o del período pagado, como AAAA-MM-DD. */
export function saasUntil(sub: Pick<SaasSubscription, 'status' | 'current_period_end' | 'trial_ends_at'>): string | null {
  const end = sub.status === 'trialing' ? sub.trial_ends_at ?? sub.current_period_end : sub.current_period_end
  return end && chileDay(end)
}

/** Lo que equivale al mes: un cobro anual se reparte en doce. */
export function saasMonthly(sub: Pick<SaasSubscription, 'billing_cycle' | 'saas_plans'>): number {
  if (!sub.saas_plans) return 0
  return sub.billing_cycle === 'annual' ? Math.round(sub.saas_plans.price_annual / 12) : sub.saas_plans.price_monthly
}
