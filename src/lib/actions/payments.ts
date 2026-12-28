'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { z } from 'zod'
import { getClubId, assertClubCapability, getClubMembershipRole } from '@/lib/actions/club-context'
import {
  calculateNextPeriodStart,
  calculatePeriodStartForPayment,
  getBillingAnchorDay,
  parseYmd,
  todayYmd,
  ymdFromDate,
  type BillingCycle,
} from '@/lib/billing-utils'
import { ONLINE_GATEWAY_IDS } from '@/lib/payment-methods'
import { activateSubscriptionForPaidPayment } from '@/lib/subscription-activation'

const paymentSchema = z.object({
  athlete_id: z.string().uuid('Alumno inválido'),
  plan_id: z.string().uuid().optional().nullable(),
  concept: z.string().min(2, 'El concepto debe tener al menos 2 caracteres'),
  amount: z.coerce.number().min(0, 'El monto no puede ser negativo'),
  status: z.enum(['pending', 'paid', 'overdue', 'failed', 'cancelled']).default('pending'),
  due_date: z.string().min(1, 'La fecha de vencimiento es requerida'),
  paid_at: z.string().optional().nullable(),
  payment_method: z.string().optional().nullable(),
  transaction_id: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
})

export type PaymentInput = z.infer<typeof paymentSchema>

// ─────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────

export async function getPayments(params?: {
  status?: string
  athleteId?: string
  athleteName?: string
  search?: string
  page?: number
  limit?: number
  from?: string
  to?: string
  amountMin?: number
  amountMax?: number
  paymentMethod?: string
  paidFrom?: string
  paidTo?: string
}) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const page = params?.page ?? 1
  const limit = params?.limit

  let athleteIdsByName: string[] | null = null
  if (params?.athleteName) {
    const { data: athlData } = await supabase
      .from('athletes').select('id').eq('club_id', clubId)
      .ilike('name', `%${params.athleteName}%`)
    const ids = (athlData ?? []).map((a) => a.id as string)
    if (ids.length === 0) return { payments: [], total: 0 }
    athleteIdsByName = ids
  }

  // Se arma como función porque el modo "sin límite" la ejecuta una vez por página.
  const buildQuery = () => {
    let query = supabase
      .from('payments')
      .select('*, athletes(id, name, photo_url), plans(id, name, billing_cycle)', { count: 'exact' })
      .eq('club_id', clubId)
      .order('due_date', { ascending: false })
      // Desempate estable: muchas cuotas comparten `due_date` y, sin él, dos páginas pueden
      // repetir u omitir filas.
      .order('id', { ascending: true })

    if (params?.status)    query = query.eq('status', params.status)
    if (params?.athleteId) query = query.eq('athlete_id', params.athleteId)
    if (params?.search)    query = query.ilike('concept', `%${params.search}%`)
    if (params?.from)      query = query.gte('due_date', params.from)
    if (params?.to)        query = query.lte('due_date', params.to)
    if (params?.amountMin != null) query = query.gte('amount', params.amountMin)
    if (params?.amountMax != null) query = query.lte('amount', params.amountMax)
    if (params?.paymentMethod)     query = query.eq('payment_method', params.paymentMethod)
    if (params?.paidFrom)  query = query.gte('paid_at', `${params.paidFrom}T00:00:00`)
    if (params?.paidTo)    query = query.lte('paid_at', `${params.paidTo}T23:59:59.999`)
    if (athleteIdsByName)  query = query.in('athlete_id', athleteIdsByName)
    return query
  }

  if (limit != null) {
    const rangeFrom = (page - 1) * limit
    const rangeTo = rangeFrom + limit - 1
    const { data, error, count } = await buildQuery().range(rangeFrom, rangeTo)
    if (error) throw new Error(error.message)
    return { payments: data ?? [], total: count ?? 0 }
  }

  // Sin límite (exportación CSV, detección de duplicados): todas las filas, paginando. Una sola
  // consulta se corta en 1.000 filas y el CSV salía incompleto sin avisar.
  const all = await fetchAllRows((from, to) => buildQuery().range(from, to))
  return { payments: all, total: all.length }
}

/** Próxima fecha de cobro por atleta según suscripciones activas (`next_billing_date`, alineado al plan/ciclo). */
export async function getNextBillingDateByAthleteIds(
  athleteIds: string[],
): Promise<Record<string, string | null>> {
  const unique = [...new Set(athleteIds.filter(Boolean))]
  if (unique.length === 0) return {}

  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('subscriptions')
    .select('athlete_id, next_billing_date')
    .eq('club_id', clubId)
    .eq('status', 'active')
    .in('athlete_id', unique)

  if (error) throw new Error(error.message)

  const map: Record<string, string | null> = {}
  for (const row of data ?? []) {
    const aid = row.athlete_id as string
    const nb = row.next_billing_date as string | null
    if (nb == null) {
      if (!(aid in map)) map[aid] = null
      continue
    }
    const cur = map[aid]
    if (cur == null || nb < cur) map[aid] = nb
  }

  return map
}

export async function getPaymentSummary() {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const data = await fetchAllRows((from, to) =>
    supabase
      .from('payments')
      .select('status, amount', { count: 'exact' })
      .eq('club_id', clubId)
      .order('id')
      .range(from, to),
  )

  const summary = {
    total_collected: 0,
    total_pending: 0,
    total_overdue: 0,
    count_overdue: 0,
  }

  for (const p of data ?? []) {
    if (p.status === 'paid')    summary.total_collected += Number(p.amount)
    if (p.status === 'pending') summary.total_pending   += Number(p.amount)
    if (p.status === 'overdue') {
      summary.total_overdue += Number(p.amount)
      summary.count_overdue++
    }
  }

  return summary
}

// ─────────────────────────────────────────────────────────────
// Mutations
// ─────────────────────────────────────────────────────────────

export type CreatePaymentResult =
  | { ok: true; payment: Record<string, unknown>; message?: string }
  | { ok: false; error: string }

/**
 * Fecha de pago → instante. Un valor de solo fecha (o la medianoche UTC que enviaba el formulario)
 * se ancla al mediodía: a medianoche UTC en Chile todavía es el día anterior, así que el pago
 * quedaba registrado con un día menos. Sin valor, es ahora.
 */
function toPaidAtDate(value?: string | null): Date {
  if (!value) return new Date()
  const dateOnly = /^(\d{4}-\d{2}-\d{2})(?:T00:00:00(?:\.0+)?Z)?$/.exec(value.trim())
  const d = dateOnly ? new Date(`${dateOnly[1]}T12:00:00`) : new Date(value)
  if (Number.isNaN(d.getTime())) throw new Error('Fecha de pago inválida')
  return d
}

/**
 * Registra un pago manual desde el panel del admin.
 *
 * Devuelve un resultado `{ ok }` en vez de lanzar: en producción Next.js enmascara el mensaje
 * de cualquier error lanzado en un Server Action (lo reemplaza por el texto genérico de
 * "Server Components render"), así que el admin nunca veía el motivo real. Devolviéndolo, el
 * formulario puede mostrar el mensaje concreto en un toast.
 */
export async function createPayment(input: PaymentInput): Promise<CreatePaymentResult> {
  try {
    await assertClubCapability('finances')
    const clubId = await getClubId()
    const parsed = paymentSchema.parse(input)
    const supabase = createAdminClient()

    // Si el pago está ligado a un plan, derivar el período para alinear la facturación y que el
    // índice único (club_id, athlete_id, plan_id, period_start) prevenga pagos duplicados del
    // mismo período (antes quedaba period_start NULL y el índice no cubría los pagos manuales).
    //
    // El ancla sale de la suscripción del alumno, NO de la fecha de vencimiento que escribe el
    // admin: el formulario propone `due_date = hoy`, así que registrar a mano un pago atrasado
    // movía el día de cobro al día del registro (alumno que cobra los 4 pasaba a cobrar los 10).
    let periodStart: string | null = null
    let periodEnd: string | null = null
    if (parsed.plan_id) {
      const [{ data: plan }, { data: sub }] = await Promise.all([
        supabase.from('plans').select('billing_cycle').eq('id', parsed.plan_id).eq('club_id', clubId).maybeSingle(),
        supabase
          .from('subscriptions')
          .select('billing_anchor_day, current_period_start')
          .eq('club_id', clubId)
          .eq('athlete_id', parsed.athlete_id)
          .in('status', ['active', 'pending_payment'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      const cycle = ((plan?.billing_cycle as string) ?? 'monthly') as BillingCycle
      const ref = parseYmd(parsed.due_date)
      const anchorDay = (sub?.billing_anchor_day as number | null) ?? getBillingAnchorDay(ref)
      const refStart = (sub?.current_period_start as string | null) ?? null
      const { periodStart: ps, periodEnd: pe } = calculatePeriodStartForPayment(
        anchorDay,
        ref,
        cycle,
        refStart ? parseYmd(refStart) : null,
      )
      periodStart = ymdFromDate(ps)
      periodEnd = pe ? ymdFromDate(pe) : null
    }

    // Ya existe una cuota viva de ese período: NO duplicamos (chocaría con el índice único, que
    // producción mostraba como un crash opaco). Si el admin la está marcando como pagada,
    // registramos el pago SOBRE la cuota existente y renovamos la suscripción — un solo paso.
    if (parsed.plan_id && periodStart) {
      const { data: existing } = await supabase
        .from('payments')
        .select('id, status, athlete_id, plan_id, period_start, period_end, amount, payment_method')
        .eq('club_id', clubId)
        .eq('athlete_id', parsed.athlete_id)
        .eq('plan_id', parsed.plan_id)
        .eq('period_start', periodStart)
        .in('status', ['pending', 'overdue', 'paid'])
        .maybeSingle()

      if (existing) {
        // Ya está pagada: nada que registrar.
        if (existing.status === 'paid') {
          return {
            ok: false,
            error: 'Este alumno ya tiene pagada la cuota de este período. No hace falta registrar otro pago.',
          }
        }

        // Cuota pendiente/vencida y el admin la marca como pagada → la pagamos directamente.
        if (parsed.status === 'paid') {
          if (
            existing.payment_method &&
            (ONLINE_GATEWAY_IDS as readonly string[]).includes(existing.payment_method)
          ) {
            return {
              ok: false,
              error: 'La cuota pendiente de este alumno es de una pasarela de pago y se confirma sola; no se marca a mano.',
            }
          }

          const paidAtDate = toPaidAtDate(parsed.paid_at)
          const method = parsed.payment_method ?? 'manual'

          const { error: updErr } = await supabase
            .from('payments')
            .update({
              status: 'paid',
              paid_at: paidAtDate.toISOString(),
              payment_method: method,
              ...(parsed.notes ? { notes: parsed.notes } : {}),
            })
            .eq('id', existing.id)
            .eq('club_id', clubId)

          if (updErr) {
            console.error('[createPayment] no se pudo marcar la cuota existente como pagada:', updErr.message)
            return { ok: false, error: `No se pudo registrar el pago: ${updErr.message}` }
          }

          await activateSubscriptionForPaidPayment(supabase, clubId, existing, paidAtDate, method)
          revalidatePath('/dashboard/subscriptions')
          revalidatePath('/dashboard/athletes')
          revalidatePath(`/dashboard/athletes/${parsed.athlete_id}`)
          revalidatePath('/dashboard/athlete')
          revalidatePath('/dashboard/payments')
          return {
            ok: true,
            payment: existing,
            message: 'Se registró el pago de la cuota pendiente del alumno.',
          }
        }

        // El admin intenta crear otra cuota NO pagada del mismo período: avisamos sin duplicar.
        return {
          ok: false,
          error: 'Este alumno ya tiene una cuota pendiente de este período. Márcala como pagada en Pagos en vez de crear un pago nuevo.',
        }
      }
    }

    const { data, error } = await supabase
      .from('payments')
      .insert({
        ...parsed,
        // Un pago que nace pagado siempre lleva fecha de pago (los tableros filtran por ella).
        paid_at:
          parsed.status === 'paid' || parsed.paid_at ? toPaidAtDate(parsed.paid_at).toISOString() : null,
        club_id: clubId,
        period_start: periodStart,
        period_end: periodEnd,
      })
      .select()
      .single()

    if (error) {
      // Backstop del índice único ante una carrera (dos registros simultáneos del mismo período).
      if (error.code === '23505' || error.message.includes('idx_payments_unique_period')) {
        return {
          ok: false,
          error: 'Este alumno ya tiene una cuota registrada para ese período. Márcala como pagada en Pagos en vez de crear un pago nuevo.',
        }
      }
      console.error('[createPayment] error al insertar el pago:', error.message)
      return { ok: false, error: `No se pudo registrar el pago: ${error.message}` }
    }

    // Auto-create subscription if payment is created as paid and linked to a plan
    if (parsed.status === 'paid' && parsed.plan_id) {
      const paidAtDate = toPaidAtDate(parsed.paid_at)
      await activateSubscriptionForPaidPayment(
        supabase,
        clubId,
        { athlete_id: parsed.athlete_id, plan_id: parsed.plan_id, period_start: periodStart, period_end: periodEnd, amount: parsed.amount },
        paidAtDate,
        parsed.payment_method ?? 'manual',
      )
      revalidatePath('/dashboard/subscriptions')
      revalidatePath('/dashboard/athletes')
      revalidatePath(`/dashboard/athletes/${parsed.athlete_id}`)
      revalidatePath('/dashboard/athlete')
    }

    revalidatePath('/dashboard/payments')
    revalidatePath(`/dashboard/athletes/${parsed.athlete_id}`)
    return { ok: true, payment: data }
  } catch (err) {
    // Cualquier fallo inesperado (validación, capability, red) se registra en el servidor y se
    // devuelve legible al formulario (producción esconde el mensaje de un throw en Server Actions).
    console.error('[createPayment] error inesperado:', err)
    const message =
      err instanceof z.ZodError
        ? err.issues[0]?.message ?? 'Revisa los datos del pago.'
        : err instanceof Error
          ? err.message
          : 'Error inesperado al registrar el pago.'
    return { ok: false, error: message }
  }
}

/**
 * Mark a single payment as paid and activate the linked subscription.
 * Previously this only updated the payment status — subscription was never touched.
 */
export async function markAsPaid(id: string, method: string, paidAt?: string) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Fetch payment before updating so we have athlete_id + plan_id
  const { data: payment, error: fetchError } = await supabase
    .from('payments')
    .select('id, athlete_id, plan_id, period_start, period_end, payment_method, amount')
    .eq('id', id)
    .eq('club_id', clubId)
    .single()

  if (fetchError || !payment) throw new Error('Pago no encontrado')

  // Los pagos por pasarela (Flow/MercadoPago/etc.) se confirman automáticamente vía
  // webhook/return; no pueden marcarse manualmente desde el panel del admin.
  if (payment.payment_method && (ONLINE_GATEWAY_IDS as readonly string[]).includes(payment.payment_method)) {
    throw new Error('Los pagos por pasarela se confirman automáticamente y no pueden marcarse manualmente.')
  }

  const paidAtDate = toPaidAtDate(paidAt)

  const { data, error } = await supabase
    .from('payments')
    .update({
      status: 'paid',
      paid_at: paidAtDate.toISOString(),
      payment_method: method,
    })
    .eq('id', id)
    .eq('club_id', clubId)
    .select()
    .single()

  if (error) throw new Error(error.message)

  // Activate subscription using the same logic as confirmTransferPayment
  if (payment.plan_id) {
    await activateSubscriptionForPaidPayment(supabase, clubId, payment, paidAtDate, method)
    revalidatePath('/dashboard/subscriptions')
    revalidatePath('/dashboard/athletes')
    revalidatePath(`/dashboard/athletes/${payment.athlete_id}`)
    revalidatePath('/dashboard/athlete')
  }

  revalidatePath('/dashboard/payments')
  return data
}

function toPaidAtIso(value: string | null): string | null {
  if (value === null || value === '') return null
  return toPaidAtDate(value).toISOString()
}

export async function updatePayment(id: string, input: {
  concept?: string
  amount?: number
  due_date?: string
  notes?: string | null
  type?: string
  payment_method?: string | null
  /** Fecha en que se registró el pago (transferencia, efectivo, etc.). */
  paid_at?: string | null
  /** Periodo cubierto por la cuota (si aplica). */
  period_start?: string | null
  period_end?: string | null
}) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: existing } = await supabase
    .from('payments')
    .select('athlete_id, period_start, period_end')
    .eq('id', id)
    .eq('club_id', clubId)
    .maybeSingle()

  const ymd = (v: unknown): string | null => (typeof v === 'string' && v.length >= 10 ? v.slice(0, 10) : null)
  const previousPeriodStart = ymd(existing?.period_start)
  const previousPeriodEnd = ymd(existing?.period_end)

  const updateRow: Record<string, unknown> = {}
  if (input.concept !== undefined) updateRow.concept = input.concept
  if (input.amount !== undefined) updateRow.amount = input.amount
  if (input.due_date !== undefined) updateRow.due_date = input.due_date
  if (input.notes !== undefined) updateRow.notes = input.notes
  if (input.type !== undefined) updateRow.type = input.type
  if (input.payment_method !== undefined) updateRow.payment_method = input.payment_method
  if (input.period_start !== undefined) updateRow.period_start = input.period_start
  if (input.period_end !== undefined) updateRow.period_end = input.period_end
  if (input.paid_at !== undefined) updateRow.paid_at = toPaidAtIso(input.paid_at)

  const { error } = await supabase
    .from('payments')
    .update(updateRow)
    .eq('id', id)
    .eq('club_id', clubId)
  if (error) throw new Error(error.message)

  const { data: pmt } = await supabase
    .from('payments')
    .select('status, athlete_id, plan_id, period_start, period_end')
    .eq('id', id)
    .eq('club_id', clubId)
    .maybeSingle()

  // La suscripción solo sigue al pago cuando el admin corrigió el PERÍODO de la cuota que define
  // su período vigente. Antes se reescribía en cada edición de un pago pagado: corregir el
  // concepto o el monto de una cuota de hace meses devolvía la suscripción a ese período viejo,
  // el cron la veía terminada y la expiraba (o volvía a facturar meses ya cubiertos).
  const newPeriodStart = ymd(pmt?.period_start)
  const newPeriodEnd = ymd(pmt?.period_end)
  const periodChanged = newPeriodStart !== previousPeriodStart || newPeriodEnd !== previousPeriodEnd

  if (pmt?.status === 'paid' && pmt.athlete_id && pmt.plan_id && newPeriodStart && periodChanged) {
    const [{ data: planRow }, { data: activeSub }] = await Promise.all([
      supabase.from('plans').select('billing_cycle').eq('id', pmt.plan_id).single(),
      supabase
        .from('subscriptions')
        .select('id, current_period_start')
        .eq('club_id', clubId)
        .eq('athlete_id', pmt.athlete_id)
        .eq('plan_id', pmt.plan_id)
        .eq('status', 'active')
        .maybeSingle(),
    ])

    const subPeriodStart = ymd(activeSub?.current_period_start)
    // Esta cuota es la del período vigente (su período anterior coincide con el de la suscripción)
    // o no tenía período y el nuevo no la hace retroceder.
    const definesCurrentPeriod = previousPeriodStart
      ? previousPeriodStart === subPeriodStart
      : !subPeriodStart || newPeriodStart >= subPeriodStart

    if (planRow?.billing_cycle && activeSub && definesCurrentPeriod) {
      const cycle = planRow.billing_cycle as BillingCycle
      const next = calculateNextPeriodStart(parseYmd(newPeriodStart), cycle)
      await supabase
        .from('subscriptions')
        .update({
          current_period_start: newPeriodStart,
          current_period_end: newPeriodEnd,
          end_date: newPeriodEnd,
          next_billing_date: next ? ymdFromDate(next) : null,
        })
        .eq('id', activeSub.id)
        .eq('club_id', clubId)
    }
  }

  revalidatePath('/dashboard/payments')
  revalidatePath('/dashboard/subscriptions')
  revalidatePath('/dashboard/athlete')
  if (existing?.athlete_id) revalidatePath(`/dashboard/athletes/${existing.athlete_id as string}`)
}

export async function updatePaymentStatus(
  id: string,
  status: 'pending' | 'paid' | 'overdue' | 'failed' | 'cancelled',
  method = 'manual',
) {
  if (status === 'paid') {
    return markAsPaid(id, method)
  }

  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('payments')
    .update({ status })
    .eq('id', id)
    .eq('club_id', clubId)
    .select()
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/payments')
  return data
}

export async function deletePayment(id: string): Promise<{ ok: boolean; error?: string }> {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: existing } = await supabase
    .from('payments')
    .select('status')
    .eq('id', id)
    .eq('club_id', clubId)
    .maybeSingle()

  if (existing?.status === 'paid') {
    // Regla de negocio esperada (no un error inesperado): se DEVUELVE para que el cliente la
    // muestre en un toast. Si se lanzara, en producción Next sanitiza el mensaje y el usuario
    // vería el error genérico ("An error occurred in the Server Components render…").
    return { ok: false, error: 'No se puede eliminar un pago ya confirmado como pagado.' }
  }

  const { error } = await supabase
    .from('payments').delete().eq('id', id).eq('club_id', clubId)
  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/payments')
  return { ok: true }
}

/**
 * Confirm a transfer payment: mark as paid and activate the subscription.
 * The payment_method is forced to 'transfer'.
 *
 * `amount` permite registrar el monto REAL transferido cuando difiere del valor del plan
 * (descuentos, becas, abonos parciales acordados). La diferencia queda anotada en `notes`
 * para dejar rastro de por qué el cobro no calza con la tarifa del plan.
 */
export async function confirmTransferPayment(paymentId: string, paidAt?: string, amount?: number) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .select('id, athlete_id, plan_id, period_start, period_end, amount, notes')
    .eq('id', paymentId)
    .eq('club_id', clubId)
    .single()

  if (paymentError || !payment) throw new Error('Pago no encontrado')

  const paidAtDate = toPaidAtDate(paidAt)

  const originalAmount = Number(payment.amount ?? 0)
  let finalAmount = originalAmount
  let notes = (payment.notes as string | null) ?? null

  if (amount !== undefined && amount !== null) {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error('El monto transferido debe ser un número mayor o igual a 0.')
    }
    finalAmount = Math.round(amount)
    if (Math.abs(finalAmount - originalAmount) >= 1) {
      const delta = finalAmount - originalAmount
      const label = delta < 0 ? 'Descuento' : 'Excedente'
      const line =
        `${label} aplicado al confirmar: transferido $${finalAmount.toLocaleString('es-CL')} ` +
        `(plan $${originalAmount.toLocaleString('es-CL')}, diferencia $${Math.abs(delta).toLocaleString('es-CL')}).`
      notes = notes ? `${notes}\n${line}` : line
    }
  }

  const { error: updateError } = await supabase
    .from('payments')
    .update({
      status: 'paid',
      paid_at: paidAtDate.toISOString(),
      payment_method: 'transfer',
      amount: finalAmount,
      notes,
    })
    .eq('id', paymentId)
    .eq('club_id', clubId)

  if (updateError) throw new Error(updateError.message)

  if (payment.plan_id && payment.athlete_id) {
    await activateSubscriptionForPaidPayment(
      supabase,
      clubId,
      { ...payment, amount: finalAmount },
      paidAtDate,
      'transfer',
    )
    revalidatePath('/dashboard/subscriptions')
    revalidatePath('/dashboard/athletes')
    revalidatePath(`/dashboard/athletes/${payment.athlete_id}`)
    revalidatePath('/dashboard/athlete')
  }

  revalidatePath('/dashboard/payments')
  return { success: true }
}

/**
 * Bulk mark multiple payments as paid.
 * For each payment linked to a plan, also activates the subscription.
 */
export async function bulkMarkAsPaid(ids: string[], method = 'manual') {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Fetch affected payments so we can activate subscriptions
  const { data: payments, error: fetchError } = await supabase
    .from('payments')
    .select('id, athlete_id, plan_id, period_start, period_end, payment_method, amount')
    .in('id', ids)
    .eq('club_id', clubId)
    .in('status', ['pending', 'overdue'])

  if (fetchError) throw new Error(fetchError.message)

  // Las pasarelas (Flow/MercadoPago/etc.) se confirman automáticamente; se excluyen de la
  // confirmación manual masiva.
  const eligible = (payments ?? []).filter(
    (p) => !p.payment_method || !(ONLINE_GATEWAY_IDS as readonly string[]).includes(p.payment_method),
  )
  const eligibleIds = eligible.map((p) => p.id)
  if (eligibleIds.length === 0) return 0

  const paidAtDate = new Date()

  // Update all eligible payments in one query
  const { error, count } = await supabase
    .from('payments')
    .update({
      status: 'paid',
      paid_at: paidAtDate.toISOString(),
      payment_method: method,
    }, { count: 'exact' })
    .in('id', eligibleIds)
    .eq('club_id', clubId)
    .in('status', ['pending', 'overdue'])

  if (error) throw new Error(error.message)

  // Activate subscriptions for each payment that has a plan
  const withPlan = eligible.filter((p) => p.plan_id)
  for (const p of withPlan) {
    await activateSubscriptionForPaidPayment(supabase, clubId, p, paidAtDate, method)
  }

  if (withPlan.length > 0) {
    revalidatePath('/dashboard/subscriptions')
    revalidatePath('/dashboard/athletes')
    revalidatePath('/dashboard/athlete')
  }

  revalidatePath('/dashboard/payments')
  return count ?? 0
}

/**
 * Sync overdue status: mark all pending payments past their due_date as overdue.
 * Call this from an admin action or a scheduled route to keep statuses current.
 * Returns the number of payments updated.
 */
export async function syncOverduePayments() {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const today = todayYmd()

  const gatewayFilter = ONLINE_GATEWAY_IDS.join(',')
  const { error, count } = await supabase
    .from('payments')
    .update({ status: 'overdue' }, { count: 'exact' })
    .eq('club_id', clubId)
    .eq('status', 'pending')
    .lt('due_date', today)
    .or(`payment_method.is.null,payment_method.not.in.(${gatewayFilter})`)

  if (error) throw new Error(error.message)

  revalidatePath('/dashboard/payments')
  revalidatePath('/dashboard/athlete/payments')
  return count ?? 0
}

/**
 * Genera una URL firmada (temporal) para ver un comprobante de transferencia del bucket PRIVADO
 * `payment-receipts`. Solo admins del club, y solo para comprobantes que pertenecen a su club
 * (la ruta empieza con `<clubId>/`). Acepta rutas nuevas o URLs públicas legacy (extrae la ruta).
 */
export async function getReceiptSignedUrl(ref: string): Promise<string | null> {
  const role = await getClubMembershipRole()
  if (role !== 'admin' && role !== 'admin_athlete') return null

  const clubId = await getClubId()
  const supabase = createAdminClient()

  let path = (ref ?? '').trim()
  const marker = '/payment-receipts/'
  const idx = path.indexOf(marker)
  if (idx >= 0) path = path.slice(idx + marker.length) // URL pública legacy → ruta interna
  path = path.split('?')[0] // descarta querystring (URLs firmadas/públicas)
  if (!path || !path.startsWith(`${clubId}/`)) return null // aislamiento por club

  const { data, error } = await supabase.storage
    .from('payment-receipts')
    .createSignedUrl(path, 60 * 10) // 10 minutos
  if (error || !data) return null
  return data.signedUrl
}
