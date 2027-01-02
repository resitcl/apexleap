/**
 * Semántica de color única para todo lo que sea "estado de pago".
 *
 * El `--primary` del dashboard se reemplaza por el color de marca del club
 * (ver `clubThemeCss`), así que un club con marca roja veía "Al día" y
 * "Pagado" en rojo — el mismo color que la mora. Los estados de cobranza usan
 * colores fijos: verde = al día, ámbar = por cobrar / esperando, rojo = vencido.
 *
 * Módulo PURO (sin dependencias de servidor): se usa en RSC y en componentes cliente.
 */

import { ONLINE_GATEWAY_IDS } from '@/lib/payment-methods'
import { isAwaitingReview, RECEIPT } from '@/lib/self-pay'
import { one } from '@/lib/supabase/one'

/** Cuotas que el club todavía no recibe. */
export const UNPAID_STATUSES = ['pending', 'overdue']

/** ¿Se cobra por una pasarela (Flow, MercadoPago…)? Esas se confirman solas, nunca a mano. */
export function isGatewayPayment(payment: { payment_method?: string | null }): boolean {
  return (ONLINE_GATEWAY_IDS as readonly string[]).includes(payment.payment_method ?? '')
}

type Announceable = { status: string; payment_method?: string | null; notes?: string | null }

/** El alumno avisó que transfirió y falta que el club lo confirme. */
export function awaitsValidation(payment: Announceable): boolean {
  if (!UNPAID_STATUSES.includes(payment.status) || isGatewayPayment(payment)) return false
  return payment.payment_method === 'transfer' || RECEIPT.test(payment.notes ?? '')
}

/**
 * Avisó que pagó, por transferencia o en efectivo, y falta que el club lo confirme. `getPayments` aplica la
 * misma regla en la base («Por validar»): si cambia una, cambia la otra.
 */
export function isAnnounced(payment: Announceable): boolean {
  return awaitsValidation(payment) || isAwaitingReview(payment)
}

/** Las notas de un pago sin el comprobante de quien avisó que transfirió. */
export function withoutReceipt(notes: string | null): string | null {
  return (notes ?? '').split('\n').filter((line) => !RECEIPT.test(line)).join('\n').trim() || null
}

/**
 * ¿Se puede anular? Solo un pago que anotó la academia: si tiene la referencia de una pasarela, el dinero sí entró y
 * lo que corresponde es devolverlo allá.
 */
export function canVoidPayment(payment: { status: string; payment_method?: string | null; transaction_id?: string | null }): boolean {
  return payment.status === 'paid' && !(isGatewayPayment(payment) && payment.transaction_id)
}

/** La línea que queda en las notas cuando se recibió un monto distinto al de la cuota, con el monto de la cuota. */
const AMOUNT_NOTE = /^(?:Descuento|Excedente) .*\((?:plan|cuota) \$([\d.]+), diferencia /

/**
 * Cómo queda el cobro al anular su pago: sin el descuento que se hizo al recibirlo ni el comprobante, y sin vencer
 * antes de que empiece su período (un pago adelantado se guardaba con vencimiento el día del aviso).
 */
export function chargeWithoutPayment(payment: { amount: number; due_date: string; period_start: string | null; notes: string | null }) {
  const lines = (withoutReceipt(payment.notes) ?? '').split('\n')
  const original = lines.map((line) => AMOUNT_NOTE.exec(line)?.[1]).find(Boolean)
  return {
    amount: original ? Number(original.replace(/\./g, '')) : Number(payment.amount),
    due_date: payment.period_start && payment.period_start > payment.due_date ? payment.period_start : payment.due_date,
    notes: lines.filter((line) => line && !AMOUNT_NOTE.test(line)).join('\n') || null,
  }
}

// ─────────────────────────────────────────────────────────────
// Estado de cobranza de un ALUMNO (derivado de cuotas + suscripción)
// ─────────────────────────────────────────────────────────────

export type AthletePaymentStatus = 'overdue' | 'validate' | 'due' | 'current' | 'none'

/** Primero lo que exige hacer algo. */
export const ATHLETE_PAYMENT_STATUSES: AthletePaymentStatus[] = ['overdue', 'validate', 'due', 'current', 'none']

export const ATHLETE_PAYMENT_STATUS_LABELS: Record<AthletePaymentStatus, string> = {
  overdue: 'Con deuda',
  validate: 'Por validar',
  due: 'Por vencer',
  current: 'Al día',
  none: 'Sin plan',
}

interface DerivableAthlete {
  payments?: Array<{ status: string; payment_method?: string | null; notes?: string | null }> | null
  subscriptions?: Array<{ status: string; next_billing_date?: string | null; plans?: unknown }> | null
}

/** La suscripción activa, si su plan se cobra cada cierto tiempo: uno gratis o de pago único no emite cuotas. */
function recurringSubscription(athlete: DerivableAthlete) {
  const active = athlete.subscriptions?.find((s) => s.status === 'active')
  const plan = one<{ price?: number | string; billing_cycle?: string }>(active?.plans)
  return plan && (Number(plan.price ?? 1) === 0 || plan.billing_cycle === 'single') ? null : active
}

/**
 * Fecha de cobro ya pasada (estrictamente antes de hoy) sin cuota emitida: el cron no generó la
 * cuota del período, pero el alumno igual está atrasado. Devuelve esa fecha, o null si no aplica.
 * Si ya hay una cuota pendiente/vencida, esa cuota manda y aquí no se cuenta otra.
 *
 * @param todayYmd fecha de hoy en formato `YYYY-MM-DD`
 */
export function unbilledOverdueSince(athlete: DerivableAthlete, todayYmd: string): string | null {
  const payments = athlete.payments ?? []
  if (payments.some((p) => UNPAID_STATUSES.includes(p.status))) return null

  const nextBilling = recurringSubscription(athlete)?.next_billing_date
  return nextBilling && nextBilling < todayYmd ? nextBilling : null
}

/**
 * Estado de cobranza de un alumno. Lo usan la lista de alumnos y el Excel «Estado de pagos».
 *
 * - Con deuda: tiene algo vencido por lo que no ha avisado un pago, o ya pasó su día de cobro sin que
 *   se emitiera la cuota.
 * - Por validar: todo lo vencido ya lo transfirió. Le toca actuar al club, no cobrarle de nuevo.
 * - Por vencer: tiene una cuota que todavía está a tiempo de pagar, o le toca pagar hoy.
 * - Al día: su próximo cobro es futuro, o su plan no vuelve a cobrarse. Sin esa condición, alguien sin
 *   cuotas emitidas aparecía al día sin pagar hace meses.
 *
 * @param todayYmd fecha de hoy en formato `YYYY-MM-DD`
 */
export function deriveAthletePaymentStatus(athlete: DerivableAthlete, todayYmd: string): AthletePaymentStatus {
  const unpaid = (athlete.payments ?? []).filter((p) => UNPAID_STATUSES.includes(p.status))
  if (unpaid.some((p) => p.status === 'overdue' && !awaitsValidation(p))) return 'overdue'
  if (unpaid.some(awaitsValidation)) return 'validate'
  if (unpaid.length > 0) return 'due'

  if (!athlete.subscriptions?.some((s) => s.status === 'active')) return 'none'

  const recurring = recurringSubscription(athlete)
  if (!recurring || (recurring.next_billing_date ?? '') > todayYmd) return 'current'
  return unbilledOverdueSince(athlete, todayYmd) ? 'overdue' : 'due'
}

// ─────────────────────────────────────────────────────────────
// Estado de una CUOTA individual (payments.status)
// ─────────────────────────────────────────────────────────────

export interface PaymentRowTone {
  label: string
  text: string
  dot: string
  bg: string
}

export const PAYMENT_ROW_STATUS_META: Record<string, PaymentRowTone> = {
  paid: {
    label: 'Pagado',
    text: 'text-success',
    dot: 'bg-success',
    bg: 'bg-success-soft',
  },
  pending: {
    label: 'Pendiente',
    text: 'text-warning',
    dot: 'bg-warning',
    bg: 'bg-warning-soft',
  },
  overdue: {
    label: 'Vencido',
    text: 'text-danger',
    dot: 'bg-danger',
    bg: 'bg-danger-soft',
  },
  failed: {
    label: 'Fallido',
    text: 'text-danger',
    dot: 'bg-danger',
    bg: 'bg-danger-soft',
  },
  cancelled: {
    label: 'Cancelado',
    text: 'text-muted-foreground',
    dot: 'bg-muted',
    bg: 'bg-muted',
  },
}

export function paymentRowTone(status: string): PaymentRowTone {
  return (
    PAYMENT_ROW_STATUS_META[status] ?? {
      label: status,
      text: 'text-muted-foreground',
      dot: 'bg-muted',
      bg: 'bg-muted',
    }
  )
}
