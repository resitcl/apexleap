import { daysBetweenYmd } from '@/lib/billing-utils'

type StatusView = { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }

const STATUSES: Record<string, StatusView> = {
  active: { label: 'Activa', variant: 'success' },
  /** Pagó por transferencia o en efectivo y el club todavía no lo confirma. */
  pending_payment: { label: 'Por validar', variant: 'warning' },
  paused: { label: 'Pausada', variant: 'secondary' },
  expired: { label: 'Vencida', variant: 'destructive' },
  cancelled: { label: 'Cancelada', variant: 'secondary' },
}

/** Cómo se muestra el estado guardado de una suscripción. */
export function subscriptionStatus(status: string): StatusView {
  return STATUSES[status] ?? { label: 'Inactiva', variant: 'secondary' }
}

/**
 * En qué está hoy: una activa que ya pasó su fecha está vencida, y en su última semana, por vencer
 * (`expiring`). Las dos fechas van como AAAA-MM-DD.
 */
export function subscriptionStateOn(today: string, status: string, endDate: string | null): string {
  if (status !== 'active' || !endDate) return status
  const days = daysBetweenYmd(today, endDate)
  return days < 0 ? 'expired' : days <= 7 ? 'expiring' : 'active'
}

/** El estado de hoy, tal como se muestra. */
export function subscriptionStatusOn(today: string, status: string, endDate: string | null): StatusView {
  const state = subscriptionStateOn(today, status, endDate)
  if (state !== 'expiring') return subscriptionStatus(state)
  const days = daysBetweenYmd(today, endDate!)
  return { label: days === 0 ? 'Vence hoy' : days === 1 ? 'Vence mañana' : `Vence en ${days} días`, variant: 'warning' }
}
