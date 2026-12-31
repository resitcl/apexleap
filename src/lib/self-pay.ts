import { isOfflinePaymentMethod } from '@/lib/payment-methods'

type OwedRow = {
  status: string
  payment_method?: string | null
  notes?: string | null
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
 * La línea que deja la app en las notas cuando alguien manda su comprobante: «Comprobante: <ruta del archivo>» o que lo
 * envió por WhatsApp. Una nota de la academia, como «Comprobante: falta», no es un aviso.
 */
export const RECEIPT = /^comprobante(: \S*\/receipts\/| enviado por whatsapp)/im

/** El archivo del comprobante, si lo adjuntó. */
export function receiptPath(notes: string): string | null {
  return notes.match(/^comprobante: (\S*\/receipts\/\S+)/im)?.[1] ?? null
}

/**
 * Mandó un comprobante: quizás el dinero ya salió, así que no se le cobra además en línea. Quien solo avisó que
 * paga en efectivo puede arrepentirse y elegir otro medio.
 */
export function sentReceipt(p: Pick<OwedRow, 'status' | 'payment_method' | 'notes'>): boolean {
  return isAwaitingReview(p) && RECEIPT.test(p.notes ?? '')
}

/** Desde el portal se paga solo el plan vigente. Lo de un plan anterior, o un cobro suelto, se arregla con el club. */
export function isPlanCharge(p: Pick<OwedRow, 'plan_id' | 'period_start'>, planId: string): boolean {
  return p.plan_id === planId && !!p.period_start
}

/**
 * Qué cuota paga el alumno desde el portal. La usan el servidor (para cobrar) y la pantalla (para
 * mostrarla), así no pueden discrepar:
 * 1. La más antigua que aún no avisa. Antes se tomaba la más antigua a secas: con una cuota ya
 *    transferida y otra vencida, el segundo pago volvía a cobrar la primera.
 * 2. Si ya avisó todas, la más antigua en revisión (`inReview`): con comprobante, solo se puede reenviar.
 * 3. `null` si no debe nada (pago adelantado).
 */
export function pickSelfPayCharge<T extends OwedRow>(
  payments: T[],
  planId: string,
): { payment: T; inReview: boolean } | null {
  const owed = payments
    .filter((p) => (p.status === 'pending' || p.status === 'overdue') && isPlanCharge(p, planId))
    .sort((a, b) => String(a.period_start).localeCompare(String(b.period_start)))
  const unpaid = owed.find((p) => !isAwaitingReview(p))
  if (unpaid) return { payment: unpaid, inReview: false }
  return owed[0] ? { payment: owed[0], inReview: true } : null
}
