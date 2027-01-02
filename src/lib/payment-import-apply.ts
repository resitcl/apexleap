/**
 * Ejecuta las operaciones de una importación de pagos ya validada (`planPaymentImport`), y las que se piden desde Claude
 * (`src/lib/mcp`), que siguen las mismas reglas.
 *
 * Usa los mismos efectos que el panel: marcar una cuota de plan como pagada renueva la suscripción
 * con `activateSubscriptionForPaidPayment` (igual que "Pagar"), condonar deja la cuota como en
 * "Condonar", y una cuota "Sin emitir" se crea como la crearía el cron y queda pagada.
 *
 * Cada cambio se aplica con una condición sobre el estado que tenía al revisar (p. ej. solo se paga
 * si sigue impaga): si alguien la tocó mientras tanto, esa fila falla con un mensaje y el resto sigue.
 * Cada cuota modificada queda con una línea en sus notas para saber de dónde vino.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import { activateSubscriptionForPaidPayment } from '@/lib/subscription-activation'
import { calculateNextPeriodStart, calculatePeriodEnd, parseYmd, ymdFromDate, type BillingCycle } from '@/lib/billing-utils'
import { formatClp, formatYmd, isGatewayMethod } from '@/lib/payment-import-format'
import type { ImportOp } from '@/lib/payment-import'

type Supabase = ReturnType<typeof createAdminClient>

export interface ApplyFailure {
  row: number
  message: string
}

export interface ApplyResult {
  applied: number
  failed: ApplyFailure[]
}

const UNPAID = ['pending', 'overdue']
/** Alumnos que se procesan a la vez; las filas de un mismo alumno van en orden, una tras otra. */
const CONCURRENCY = 4

class RowError extends Error {}

function appendNotes(existing: string | null | undefined, lines: (string | null | undefined)[]): string | null {
  const add = lines.filter((l): l is string => !!l && l.trim().length > 0)
  if (add.length === 0) return existing ?? null
  return [existing?.trim() || null, ...add].filter(Boolean).join('\n')
}

/** Cómo queda dicho en la cuota de dónde vino el cambio. */
const SOURCES = {
  excel: {
    trace: 'Actualizado por importación de Excel',
    when: 'al importar',
    waived: 'Condonada por importación de Excel',
    changed: 'La cuota cambió en Apex mientras se importaba; no se modificó. Vuelve a subir el archivo para revisarla.',
  },
  claude: {
    trace: 'Registrado desde Claude',
    when: 'desde Claude',
    waived: 'Condonada desde Claude',
    changed: 'La cuota cambió en Apex mientras se aplicaba; no se modificó. Hay que revisarla de nuevo.',
  },
}
export type ApplySource = keyof typeof SOURCES

function amountNote(paid: number, original: number, when: string): string | null {
  if (paid === original) return null
  const label = paid < original ? 'Descuento' : 'Excedente'
  return `${label} registrado ${when}: pagado ${formatClp(paid)} (cuota ${formatClp(original)}, diferencia ${formatClp(Math.abs(paid - original))}).`
}

async function loadPayment(supabase: Supabase, clubId: string, id: string) {
  const { data, error } = await supabase
    .from('payments')
    .select('id, athlete_id, plan_id, period_start, period_end, status, amount, notes, payment_method')
    .eq('id', id)
    .eq('club_id', clubId)
    .maybeSingle()
  if (error) throw new RowError(error.message)
  if (!data) throw new RowError('La cuota ya no existe en Apex.')
  return data as {
    id: string
    athlete_id: string
    plan_id: string | null
    period_start: string | null
    period_end: string | null
    status: string
    amount: number | string
    notes: string | null
    payment_method: string | null
  }
}

export async function applyPaymentImport(opts: {
  clubId: string
  /** Usuario que importa (queda como quien condonó). */
  userId: string
  todayYmd: string
  ops: ImportOp[]
  /** Enviar el comprobante por correo a los alumnos de las cuotas de plan que se pagan. */
  sendReceipts: boolean
  /** De dónde viene. Por defecto, del Excel. */
  source?: ApplySource
}): Promise<ApplyResult> {
  const { clubId, userId, sendReceipts } = opts
  const supabase = createAdminClient()
  const source = SOURCES[opts.source ?? 'excel']
  const changedMeanwhile = () => new RowError(source.changed)
  const trace = `${source.trace} el ${formatYmd(opts.todayYmd)}.`

  async function pay(op: {
    paymentId: string
    paidAt: string
    method: string
    amount: number
    originalAmount: number
    set: { due_date?: string; concept?: string }
    note: string | null
  }) {
    const p = await loadPayment(supabase, clubId, op.paymentId)
    if (p.status === 'paid') throw new RowError('La cuota ya estaba pagada en Apex.')
    if (!UNPAID.includes(p.status)) throw changedMeanwhile()
    if (isGatewayMethod(p.payment_method)) {
      throw new RowError('La cuota tiene un pago en línea en curso: se confirma sola y no se marca a mano.')
    }
    const paidAtDate = parseYmd(op.paidAt)
    const { data, error } = await supabase
      .from('payments')
      .update({
        ...op.set,
        status: 'paid',
        paid_at: paidAtDate.toISOString(),
        payment_method: op.method,
        amount: op.amount,
        notes: appendNotes(p.notes, [trace, amountNote(op.amount, op.originalAmount, source.when), op.note]),
      })
      .eq('id', p.id)
      .eq('club_id', clubId)
      .in('status', UNPAID)
      .select('id')
    if (error) throw new RowError(error.message)
    if (!data?.length) throw changedMeanwhile()

    if (p.plan_id) {
      await activateSubscriptionForPaidPayment(
        supabase,
        clubId,
        {
          athlete_id: p.athlete_id,
          plan_id: p.plan_id,
          period_start: p.period_start,
          period_end: p.period_end,
          amount: op.amount,
        },
        paidAtDate,
        op.method,
        { notifyAthlete: sendReceipts },
      )
    }
  }

  async function waive(op: { paymentId: string; set: { amount?: number; due_date?: string; concept?: string }; reason: string | null }) {
    const p = await loadPayment(supabase, clubId, op.paymentId)
    if (!UNPAID.includes(p.status)) throw changedMeanwhile()
    const { data, error } = await supabase
      .from('payments')
      .update({
        ...op.set,
        ...waived(op.reason),
        notes: appendNotes(p.notes, [trace]),
      })
      .eq('id', p.id)
      .eq('club_id', clubId)
      .in('status', UNPAID)
      .select('id')
    if (error) throw new RowError(error.message)
    if (!data?.length) throw changedMeanwhile()
  }

  /** La cuota de un período que ya está emitida, aunque al revisar todavía no lo estuviera. */
  async function findIssued(athleteId: string, periodStart: string) {
    const { data, error } = await supabase
      .from('payments')
      .select('id, status, amount, payment_method')
      .eq('club_id', clubId)
      .eq('athlete_id', athleteId)
      .eq('period_start', periodStart)
      .in('status', ['pending', 'overdue', 'paid'])
      .limit(1)
      .maybeSingle()
    if (error) throw new RowError(error.message)
    return data
  }

  const waived = (reason: string | null) => ({
    status: 'cancelled',
    is_waived: true,
    waived_at: new Date().toISOString(),
    waived_by: userId,
    waiver_reason: reason || source.waived,
  })

  /** El ciclo con que se cobra un plan. */
  async function planCycle(planId: string): Promise<BillingCycle> {
    const { data: plan } = await supabase.from('plans').select('billing_cycle').eq('id', planId).eq('club_id', clubId).maybeSingle()
    if (!plan) throw new RowError('El plan del alumno ya no existe.')
    return (plan.billing_cycle as BillingCycle) ?? 'monthly'
  }

  async function run(op: ImportOp) {
    switch (op.kind) {
      case 'pay':
        return pay(op)

      case 'correct': {
        const p = await loadPayment(supabase, clubId, op.paymentId)
        if (p.status !== 'paid') throw changedMeanwhile()
        const row: Record<string, unknown> = { notes: appendNotes(p.notes, [trace, op.note]) }
        if (op.set.amount !== undefined) row.amount = op.set.amount
        if (op.set.paid_at) row.paid_at = parseYmd(op.set.paid_at).toISOString()
        if (op.set.payment_method) row.payment_method = op.set.payment_method
        if (op.set.due_date) row.due_date = op.set.due_date
        if (op.set.concept) row.concept = op.set.concept
        const { data, error } = await supabase
          .from('payments')
          .update(row)
          .eq('id', p.id)
          .eq('club_id', clubId)
          .eq('status', 'paid')
          .select('id')
        if (error) throw new RowError(error.message)
        if (!data?.length) throw changedMeanwhile()
        return
      }

      case 'update': {
        const p = await loadPayment(supabase, clubId, op.paymentId)
        if (!UNPAID.includes(p.status)) throw changedMeanwhile()
        const { data, error } = await supabase
          .from('payments')
          .update({ ...op.set, notes: appendNotes(p.notes, [trace, op.note]) })
          .eq('id', p.id)
          .eq('club_id', clubId)
          .in('status', UNPAID)
          .select('id')
        if (error) throw new RowError(error.message)
        if (!data?.length) throw changedMeanwhile()
        return
      }

      case 'waive':
        return waive(op)

      case 'payUnissued': {
        // Si el cron la emitió entre la revisión y la confirmación, se paga esa cuota.
        const issued = await findIssued(op.athleteId, op.periodStart)
        if (issued?.status === 'paid') throw new RowError('La cuota ya estaba pagada en Apex.')
        if (issued) {
          return pay({
            paymentId: issued.id as string,
            paidAt: op.paidAt,
            method: op.method,
            amount: op.amount,
            originalAmount: Math.round(Number(issued.amount ?? 0)),
            set: {},
            note: op.note,
          })
        }

        const cycle = await planCycle(op.planId)
        const end = calculatePeriodEnd(parseYmd(op.periodStart), cycle)
        const periodEnd = end ? ymdFromDate(end) : null
        const paidAtDate = parseYmd(op.paidAt)

        const { error } = await supabase.from('payments').insert({
          club_id: clubId,
          athlete_id: op.athleteId,
          plan_id: op.planId,
          subscription_id: op.subscriptionId,
          concept: op.concept,
          amount: op.amount,
          status: 'paid',
          due_date: op.periodStart,
          paid_at: paidAtDate.toISOString(),
          payment_method: op.method,
          period_start: op.periodStart,
          period_end: periodEnd,
          notes: appendNotes(null, [trace, amountNote(op.amount, op.planPrice, source.when), op.note]),
        })
        if (error) {
          if (error.code === '23505') throw changedMeanwhile()
          throw new RowError(error.message)
        }

        await activateSubscriptionForPaidPayment(
          supabase,
          clubId,
          {
            athlete_id: op.athleteId,
            plan_id: op.planId,
            period_start: op.periodStart,
            period_end: periodEnd,
            amount: op.amount,
          },
          paidAtDate,
          op.method,
          { notifyAthlete: sendReceipts },
        )
        return
      }

      case 'waiveUnissued': {
        const issued = await findIssued(op.athleteId, op.periodStart)
        if (issued?.status === 'paid') throw new RowError('La cuota ya estaba pagada en Apex.')
        if (isGatewayMethod(issued?.payment_method)) {
          throw new RowError('La cuota tiene un pago en línea en curso: se confirma sola y no se condona.')
        }
        if (issued) return waive({ paymentId: issued.id as string, set: {}, reason: op.reason })

        // Como si el cron la emitiera: el plan avanza a su próximo período y esta cuota queda condonada. Primero avanza el
        // plan, y solo si nadie lo movió: así dos confirmaciones a la vez no condonan dos cuotas.
        const cycle = await planCycle(op.planId)
        const start = parseYmd(op.periodStart)
        const [end, next] = [calculatePeriodEnd(start, cycle), calculateNextPeriodStart(start, cycle)]
        const periodEnd = end ? ymdFromDate(end) : null
        const { data: moved, error: moveError } = await supabase
          .from('subscriptions')
          .update({
            next_billing_date: next ? ymdFromDate(next) : null,
            current_period_start: op.periodStart,
            current_period_end: periodEnd,
            end_date: periodEnd,
          })
          .eq('id', op.subscriptionId)
          .eq('club_id', clubId)
          .eq('status', 'active')
          .eq('next_billing_date', op.periodStart)
          .select('id')
        if (moveError) throw new RowError(moveError.message)
        if (!moved.length) throw changedMeanwhile()

        const { error } = await supabase.from('payments').insert({
          club_id: clubId,
          athlete_id: op.athleteId,
          plan_id: op.planId,
          subscription_id: op.subscriptionId,
          concept: op.concept,
          amount: op.planPrice,
          due_date: op.periodStart,
          period_start: op.periodStart,
          period_end: periodEnd,
          ...waived(op.reason),
          notes: trace,
        })
        if (error) throw new RowError(`El próximo cobro avanzó, pero la cuota condonada no quedó en el historial: ${error.message}`)
        return
      }

      case 'create': {
        const { error } = await supabase.from('payments').insert({
          club_id: clubId,
          athlete_id: op.athleteId,
          concept: op.concept,
          amount: op.amount,
          status: op.status,
          due_date: op.dueDate,
          paid_at: op.status === 'paid' && op.paidAt ? parseYmd(op.paidAt).toISOString() : null,
          payment_method: op.method,
          notes: appendNotes(null, [trace, op.note]),
        })
        if (error) throw new RowError(error.message)
        return
      }
    }
  }

  // Las filas de un mismo alumno van en el orden del archivo (pagar una cuota vieja y luego la del
  // mes deja la suscripción en el período correcto); alumnos distintos, en paralelo.
  const byAthlete = new Map<string, ImportOp[]>()
  for (const op of [...opts.ops].sort((a, b) => a.row - b.row)) {
    byAthlete.set(op.athleteId, [...(byAthlete.get(op.athleteId) ?? []), op])
  }
  const queues = [...byAthlete.values()]

  let applied = 0
  const failed: ApplyFailure[] = []

  async function worker() {
    for (let q = queues.shift(); q; q = queues.shift()) {
      for (const op of q) {
        try {
          await run(op)
          applied++
        } catch (e) {
          if (!(e instanceof RowError)) console.error('[applyPaymentImport] fila', op.row, e)
          failed.push({
            row: op.row,
            message: e instanceof RowError ? e.message : 'Error inesperado al aplicar esta fila.',
          })
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queues.length) }, worker))

  failed.sort((a, b) => a.row - b.row)
  return { applied, failed }
}
