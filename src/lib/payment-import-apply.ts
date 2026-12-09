/**
 * Ejecuta las operaciones de una importación de pagos ya validada (`planPaymentImport`).
 *
 * Usa los mismos efectos que el panel: marcar una cuota de plan como pagada renueva la suscripción
 * con `activateSubscriptionForPaidPayment` (igual que "Pagar"), condonar deja la cuota como en
 * "Condonar", y una cuota "Sin emitir" se crea como la crearía el cron y queda pagada.
 *
 * Cada cambio se aplica con una condición sobre el estado que tenía al revisar (p. ej. solo se paga
 * si sigue impaga): si alguien la tocó mientras tanto, esa fila falla con un mensaje y el resto sigue.
 * Cada cuota modificada queda con una línea en sus notas para saber que vino de una importación.
 */

import { createAdminClient } from '@/lib/supabase/admin'
import { activateSubscriptionForPaidPayment } from '@/lib/subscription-activation'
import { calculatePeriodEnd, parseYmd, ymdFromDate, type BillingCycle } from '@/lib/billing-utils'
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

function amountNote(paid: number, original: number): string | null {
  if (paid === original) return null
  const label = paid < original ? 'Descuento' : 'Excedente'
  return `${label} registrado al importar: pagado ${formatClp(paid)} (cuota ${formatClp(original)}, diferencia ${formatClp(Math.abs(paid - original))}).`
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

function changedMeanwhile(): RowError {
  return new RowError('La cuota cambió en Apex mientras se importaba; no se modificó. Vuelve a subir el archivo para revisarla.')
}

export async function applyPaymentImport(opts: {
  clubId: string
  /** Usuario que importa (queda como quien condonó). */
  userId: string
  todayYmd: string
  ops: ImportOp[]
  /** Enviar el comprobante por correo a los alumnos de las cuotas de plan que se pagan. */
  sendReceipts: boolean
}): Promise<ApplyResult> {
  const { clubId, userId, sendReceipts } = opts
  const supabase = createAdminClient()
  const trace = `Actualizado por importación de Excel el ${formatYmd(opts.todayYmd)}.`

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
        notes: appendNotes(p.notes, [trace, amountNote(op.amount, op.originalAmount), op.note]),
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

      case 'waive': {
        const p = await loadPayment(supabase, clubId, op.paymentId)
        if (!UNPAID.includes(p.status)) throw changedMeanwhile()
        const { data, error } = await supabase
          .from('payments')
          .update({
            ...op.set,
            status: 'cancelled',
            is_waived: true,
            waived_at: new Date().toISOString(),
            waived_by: userId,
            waiver_reason: op.reason || 'Condonada por importación de Excel',
            notes: appendNotes(p.notes, [trace]),
          })
          .eq('id', p.id)
          .eq('club_id', clubId)
          .in('status', UNPAID)
          .select('id')
        if (error) throw new RowError(error.message)
        if (!data?.length) throw changedMeanwhile()
        return
      }

      case 'payUnissued': {
        // Si el cron la emitió entre la revisión y la confirmación, se paga esa cuota.
        const { data: issued } = await supabase
          .from('payments')
          .select('id, status, amount')
          .eq('club_id', clubId)
          .eq('athlete_id', op.athleteId)
          .eq('period_start', op.periodStart)
          .in('status', ['pending', 'overdue', 'paid'])
          .limit(1)
          .maybeSingle()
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

        const { data: plan } = await supabase
          .from('plans')
          .select('billing_cycle')
          .eq('id', op.planId)
          .eq('club_id', clubId)
          .maybeSingle()
        if (!plan) throw new RowError('El plan del alumno ya no existe.')
        const cycle = (plan.billing_cycle as BillingCycle) ?? 'monthly'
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
          notes: appendNotes(null, [trace, amountNote(op.amount, op.planPrice), op.note]),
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
