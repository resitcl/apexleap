import { isOfflinePaymentMethod } from '@/lib/payment-methods'

type OwedRow = {
  status: string
  payment_method?: string | null
  plan_id?: string | null
  period_start?: string | null
}

/**
 * "En revisión": el alumno ya avisó el pago por transferencia/efectivo y falta que el club lo valide.
 * La cuota conserva su estado (`pending`/`overdue`) y su vencimiento reales.
 */
export function isAwaitingReview(p: Pick<OwedRow, 'status' | 'payment_method'>): boolean {
  return (p.status === 'pending' || p.status === 'overdue') && isOfflinePaymentMethod(p.payment_method ?? '')
}

/**
 * Qué cuota paga el alumno desde el portal. La usan el servidor (para cobrar) y la pantalla (para
 * mostrarla), así no pueden discrepar:
 * 1. La más antigua que aún no avisa. Antes se tomaba la más antigua a secas: con una cuota ya
 *    transferida y otra vencida, el segundo pago volvía a cobrar la primera.
 * 2. Si ya avisó todas, la más antigua en revisión (`inReview`): solo se puede reenviar el aviso.
 * 3. `null` si no debe nada (pago adelantado).
 */
export function pickSelfPayCharge<T extends OwedRow>(
  payments: T[],
  planId: string,
): { payment: T; inReview: boolean } | null {
  const owed = payments
    .filter((p) => (p.status === 'pending' || p.status === 'overdue') && p.plan_id === planId && p.period_start)
    .sort((a, b) => String(a.period_start).localeCompare(String(b.period_start)))
  const unpaid = owed.find((p) => !isAwaitingReview(p))
  if (unpaid) return { payment: unpaid, inReview: false }
  return owed[0] ? { payment: owed[0], inReview: true } : null
}
