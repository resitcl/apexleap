/**
 * Foto de cobranza por alumno para la exportación "Estado de pagos".
 *
 * Módulo PURO (sin servidor ni Supabase): recibe las filas ya leídas y devuelve, por alumno, su
 * estado de pago, el último pago y lo que le toca pagar en el mes en curso. Usa las mismas reglas
 * que el resto del panel para que el Excel cuadre con lo que el admin ve en pantalla:
 *  - Estado del alumno: `deriveAthletePaymentStatus` (misma regla que la tabla de Alumnos).
 *  - Cuota del mes: cuota con vencimiento en el mes calendario; si aún no se emitió, la que
 *    programa la suscripción activa (`next_billing_date`) — mismo criterio que el panel
 *    "Cobranza del mes" de Pagos.
 *  - Deuda anterior: cuotas impagas que vencieron antes del mes, más la cuota que el cron no
 *    alcanzó a emitir (una sola, no se inventan meses), igual que la deuda de la tabla de Alumnos.
 * Todas las fechas van en hora del club (`todayYmd` del llamador), nunca en UTC.
 */

import { nowInTimeZone, ymdFromDate } from '@/lib/billing-utils'
import { deriveAthletePaymentStatus, type AthletePaymentStatus } from '@/lib/payment-status'

export interface ExportPaymentRow {
  id?: string
  plan_id?: string | null
  updated_at?: string | null
  /** Plan de la cuota (embed de PostgREST: objeto o arreglo). */
  plans?: { name?: string | null } | { name?: string | null }[] | null
  status: string
  amount: number | string | null
  due_date: string | null
  period_start?: string | null
  paid_at: string | null
  payment_method?: string | null
  /** Dicen si avisó que transfirió (ver `awaitsValidation`). */
  notes?: string | null
  concept?: string | null
}

type PlanEmbed = { name?: string | null; price?: number | string | null; billing_cycle?: string | null }

export interface ExportSubscriptionRow {
  id?: string
  plan_id?: string | null
  status: string
  next_billing_date?: string | null
  /** PostgREST devuelve el embed como objeto o como arreglo según la relación. */
  plans?: PlanEmbed | PlanEmbed[] | null
}

export interface ExportAthleteRow {
  payments?: ExportPaymentRow[] | null
  subscriptions?: ExportSubscriptionRow[] | null
}

/**
 * Situación de la cuota del mes en curso.
 * - paid: pagada.
 * - pending: emitida y aún dentro de plazo (o esperando validación / pasarela).
 * - overdue: vencida (emitida o no).
 * - scheduled: la suscripción la cobra este mes pero todavía no se emite.
 * - none: el alumno no tiene cobro este mes (sin plan, plan no mensual, o facturación cortada).
 */
export type MonthChargeState = 'paid' | 'pending' | 'overdue' | 'scheduled' | 'none'

export const MONTH_CHARGE_LABELS: Record<MonthChargeState, string> = {
  paid: 'Pagada',
  pending: 'Pendiente',
  overdue: 'Vencida',
  scheduled: 'Programada (sin emitir)',
  none: 'Sin cobro este mes',
}

export interface AthletePaymentSnapshot {
  status: AthletePaymentStatus
  planName: string | null
  planPrice: number | null
  lastPayment: {
    /** Día del pago en hora del club (YYYY-MM-DD). */
    date: string
    amount: number
    method: string | null
    concept: string | null
  } | null
  month: {
    state: MonthChargeState
    /** Vencimiento de la cuota del mes (YYYY-MM-DD), o null si no hay cobro este mes. */
    dueDate: string | null
    /** Monto total de la cuota (o cuotas) del mes, pagado o no. */
    amount: number
    /** Lo que falta pagar del mes. */
    unpaid: number
  }
  /** Cuotas impagas de meses anteriores. */
  previousDebt: number
  /** Saldo del mes + deuda anterior. */
  totalToPay: number
}

const UNPAID = new Set(['pending', 'overdue'])
/** Estados que representan un cobro real (fallidos y cancelados/condonados no cuentan). */
const BILLED = new Set(['paid', 'pending', 'overdue'])

function money(v: number | string | null | undefined): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

function planOf(sub: ExportSubscriptionRow | undefined): PlanEmbed | null {
  const raw = sub?.plans ?? null
  return Array.isArray(raw) ? (raw[0] ?? null) : raw
}

/** Primer y último día (YYYY-MM-DD) del mes de `todayYmd`. */
export function monthBounds(todayYmd: string): { start: string; end: string } {
  const y = Number(todayYmd.slice(0, 4))
  const m = Number(todayYmd.slice(5, 7))
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}` }
}

/** Día calendario (YYYY-MM-DD) de un timestamp, en la zona del club. */
export function ymdInTimeZone(iso: string, timeZone: string): string {
  return ymdFromDate(nowInTimeZone(timeZone, new Date(iso)))
}

/**
 * Cuota que la suscripción activa ya debería cobrar (hasta fin de mes) y que todavía no existe
 * como fila en `payments`: el cron la emite el día de cobro, así que puede estar programada para
 * más adelante en el mes o haberse quedado sin emitir.
 *  - Fecha de cobro dentro del mes en curso: siempre cuenta (programada o atrasada).
 *  - Fecha de un mes anterior: cuenta solo si el alumno no tiene otra cuota impaga (si la tiene,
 *    esa es la deuda y no se inventan meses; misma regla que `unbilledOverdueSince`).
 * Nunca se cuenta si ya hay una cuota de ese período (p. ej. un checkout abierto antes de la fecha).
 */
export function unissuedCharge(
  athlete: ExportAthleteRow,
  todayYmd: string,
): { date: string; amount: number; subscriptionId: string | null; planId: string | null; planName: string | null } | null {
  const payments = athlete.payments ?? []
  const activeSub = (athlete.subscriptions ?? []).find((s) => s.status === 'active')
  const plan = planOf(activeSub)
  const price = plan && plan.price != null ? money(plan.price) : 0
  const date = activeSub?.next_billing_date?.slice(0, 10) ?? null
  if (!activeSub || !date || price <= 0) return null

  const { start: monthStart, end: monthEnd } = monthBounds(todayYmd)
  if (date > monthEnd) return null
  const alreadyBilled = payments.some(
    (p) => BILLED.has(p.status) && (p.period_start ?? p.due_date)?.slice(0, 10) === date,
  )
  if (alreadyBilled) return null
  if (date < monthStart && payments.some((p) => UNPAID.has(p.status))) return null

  return { date, amount: price, subscriptionId: activeSub.id ?? null, planId: activeSub.plan_id ?? null, planName: plan?.name ?? null }
}

/**
 * @param todayYmd hoy en hora del club (YYYY-MM-DD)
 * @param timeZone zona del club, para pasar `paid_at` a día local
 */
export function buildAthletePaymentSnapshot(
  athlete: ExportAthleteRow,
  todayYmd: string,
  timeZone: string,
): AthletePaymentSnapshot {
  const payments = athlete.payments ?? []
  const subscriptions = athlete.subscriptions ?? []
  const { start: monthStart, end: monthEnd } = monthBounds(todayYmd)

  const status = deriveAthletePaymentStatus({ payments, subscriptions }, todayYmd)
  const activeSub = subscriptions.find((s) => s.status === 'active')
  const plan = planOf(activeSub)
  const planPrice = plan && plan.price != null ? money(plan.price) : null

  // ── Último pago ──
  const lastPaid = payments
    .filter((p) => p.status === 'paid' && p.paid_at)
    .reduce<ExportPaymentRow | null>((best, p) => (!best || p.paid_at! > best.paid_at! ? p : best), null)
  const lastPayment = lastPaid
    ? {
        date: ymdInTimeZone(lastPaid.paid_at!, timeZone),
        amount: money(lastPaid.amount),
        method: lastPaid.payment_method ?? null,
        concept: lastPaid.concept ?? null,
      }
    : null

  // ── Cuota del mes ──
  // Cuotas emitidas que vencen este mes…
  const charges = payments
    .filter((p) => {
      const due = p.due_date?.slice(0, 10)
      return BILLED.has(p.status) && !!due && due >= monthStart && due <= monthEnd
    })
    .map((p) => ({ status: p.status, due: p.due_date!.slice(0, 10), amount: money(p.amount) }))

  // …más la que la suscripción ya debería haber cobrado y todavía no existe como cuota.
  const unissued = unissuedCharge(athlete, todayYmd)
  if (unissued && unissued.date >= monthStart) {
    charges.push({ status: unissued.date < todayYmd ? 'overdue' : 'scheduled', due: unissued.date, amount: unissued.amount })
  }

  let month: AthletePaymentSnapshot['month']
  if (charges.length > 0) {
    const unpaid = charges.filter((c) => c.status !== 'paid')
    const has = (st: string) => charges.some((c) => c.status === st)
    month = {
      state: has('overdue') ? 'overdue' : has('pending') ? 'pending' : has('scheduled') ? 'scheduled' : 'paid',
      // Si queda algo por pagar, la fecha que importa es la de lo impago.
      dueDate: (unpaid.length > 0 ? unpaid : charges).map((c) => c.due).sort()[0],
      amount: charges.reduce((s, c) => s + c.amount, 0),
      unpaid: unpaid.reduce((s, c) => s + c.amount, 0),
    }
  } else {
    month = { state: 'none', dueDate: null, amount: 0, unpaid: 0 }
  }

  // ── Deuda de meses anteriores ──
  let previousDebt = payments
    .filter((p) => UNPAID.has(p.status) && !!p.due_date && p.due_date.slice(0, 10) < monthStart)
    .reduce((s, p) => s + money(p.amount), 0)
  // Fecha de cobro de un mes anterior que el cron nunca emitió: es deuda (una sola cuota).
  if (unissued && unissued.date < monthStart) previousDebt += unissued.amount

  return {
    status,
    planName: plan?.name ?? null,
    planPrice,
    lastPayment,
    month,
    previousDebt,
    totalToPay: month.unpaid + previousDebt,
  }
}
