'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { z } from 'zod'
import { getClubId, assertClubCapability } from '@/lib/actions/club-context'
import {
  calculatePeriodEnd,
  calculateNextPeriodStart,
  getBillingAnchorDay,
  monthlyEquivalent,
  nowInTimeZone,
  parseYmd,
  ymdFromDate,
  type BillingCycle,
} from '@/lib/billing-utils'
import { cancelPriorSubscriptions } from '@/lib/subscription-activation'
import { getClubTimeZone } from '@/lib/club-timezone'
import { UNPAID_STATUSES } from '@/lib/payment-status'

const subscriptionSchema = z.object({
  athlete_id: z.string().uuid(),
  plan_id: z.string().uuid(),
  status: z.enum(['active', 'paused', 'cancelled', 'expired']).default('active'),
  start_date: z.string().min(1),
  end_date: z.string().optional().nullable(),
  payment_method: z.string().optional().nullable(),
  auto_renew: z.boolean().default(true),
  notes: z.string().optional().nullable(),
})

export type SubscriptionInput = z.infer<typeof subscriptionSchema>


/** Todas las suscripciones del club, de la más nueva a la más antigua. Cada pago confirmado crea una. */
export async function getSubscriptions() {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()
  return fetchAllRows((from, to) =>
    supabase
      .from('subscriptions')
      .select('*, athletes(id, name, photo_url), plans(id, name, price, billing_cycle)', { count: 'exact' })
      .eq('club_id', clubId)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  )
}

export async function createSubscription(input: SubscriptionInput) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const parsed = subscriptionSchema.parse(input)
  const supabase = createAdminClient()

  // Poblar las anclas de facturación server-side (igual que renewSubscription). Sin ellas
  // el motor de cron ignora la suscripción (no genera cuotas ni la expira nunca).
  const { data: plan } = await supabase
    .from('plans')
    .select('billing_cycle')
    .eq('id', parsed.plan_id)
    .eq('club_id', clubId)
    .single()
  const cycle = ((plan?.billing_cycle as string) ?? 'monthly') as BillingCycle

  const startDate = parseYmd(parsed.start_date)
  const periodEnd = calculatePeriodEnd(startDate, cycle)
  const endStr = parsed.end_date || (periodEnd ? ymdFromDate(periodEnd) : null)
  const anchorDay = getBillingAnchorDay(startDate)
  const nextStart = calculateNextPeriodStart(startDate, cycle)
  const nextBillingStr = nextStart ? ymdFromDate(nextStart) : null

  await cancelPriorSubscriptions(supabase, clubId, parsed.athlete_id)

  const { data, error } = await supabase
    .from('subscriptions')
    .insert({
      ...parsed,
      club_id: clubId,
      end_date: endStr,
      billing_anchor_day: anchorDay,
      current_period_start: parsed.start_date,
      current_period_end: endStr,
      next_billing_date: nextBillingStr,
    })
    .select('*, athletes(id, name), plans(id, name, price, billing_cycle)')
    .single()

  if (error) throw new Error(error.message)

  revalidatePath('/dashboard/subscriptions')
  revalidatePath(`/dashboard/athletes/${parsed.athlete_id}`)
  return data
}

export async function renewSubscription(id: string) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: existing, error: fetchErr } = await supabase
    .from('subscriptions')
    .select('athlete_id, plan_id, payment_method, auto_renew, plans(billing_cycle)')
    .eq('id', id).eq('club_id', clubId).single()
  if (fetchErr || !existing) throw new Error('Suscripción no encontrada')

  const startDate = nowInTimeZone(await getClubTimeZone())
  const startStr = ymdFromDate(startDate)
  const plansData = existing.plans as unknown as { billing_cycle: string } | null
  const billingCycle = (plansData?.billing_cycle ?? 'monthly') as BillingCycle

  const periodEnd = calculatePeriodEnd(startDate, billingCycle)
  const endStr = periodEnd ? ymdFromDate(periodEnd) : null
  const anchorDay = getBillingAnchorDay(startDate)
  const nextStart = calculateNextPeriodStart(startDate, billingCycle)
  const nextBillingStr = nextStart ? ymdFromDate(nextStart) : null

  await cancelPriorSubscriptions(supabase, clubId, existing.athlete_id, id)

  const { data, error } = await supabase.from('subscriptions').insert({
    club_id: clubId,
    athlete_id: existing.athlete_id,
    plan_id: existing.plan_id,
    status: 'active',
    start_date: startStr,
    end_date: endStr,
    payment_method: existing.payment_method,
    auto_renew: existing.auto_renew,
    billing_anchor_day: anchorDay,
    current_period_start: startStr,
    current_period_end: endStr,
    next_billing_date: nextBillingStr,
  }).select().single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/subscriptions')
  revalidatePath(`/dashboard/athletes/${existing.athlete_id}`)
  return data
}

export async function updateSubscriptionStatus(
  id: string,
  status: 'active' | 'paused' | 'cancelled' | 'expired'
) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Una inscripción que nunca se confirmó no deja deuda: su pago se cancela con ella.
  if (status === 'cancelled') {
    const { data: unconfirmed } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('id', id)
      .eq('club_id', clubId)
      .eq('status', 'pending_payment')
      .maybeSingle()
    if (unconfirmed) {
      const { error: payError } = await supabase
        .from('payments')
        .update({ status: 'cancelled' })
        .eq('club_id', clubId)
        .eq('subscription_id', id)
        .in('status', UNPAID_STATUSES)
      if (payError) throw new Error(payError.message)
    }
  }

  const { data, error } = await supabase
    .from('subscriptions')
    .update({ status })
    .eq('id', id)
    .eq('club_id', clubId)
    .select()
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/subscriptions')
  return data
}

/** Ajuste manual de vigencia (fin de suscripción y fin del periodo facturado actual). */
export async function updateSubscriptionDates(
  id: string,
  input: { end_date?: string | null; current_period_end?: string | null }
) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const updateRow: Record<string, unknown> = {}
  if (input.end_date !== undefined) updateRow.end_date = input.end_date
  if (input.current_period_end !== undefined) updateRow.current_period_end = input.current_period_end

  if (Object.keys(updateRow).length === 0) {
    throw new Error('No hay cambios')
  }

  const { data, error } = await supabase
    .from('subscriptions')
    .update(updateRow)
    .eq('id', id)
    .eq('club_id', clubId)
    .select('athlete_id')
    .single()

  if (error) throw new Error(error.message)

  revalidatePath('/dashboard/subscriptions')
  revalidatePath('/dashboard/athlete')
  if (data?.athlete_id) {
    revalidatePath(`/dashboard/athletes/${data.athlete_id as string}`)
  }
  return data
}

export async function getSubscriptionStats() {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Paginado: cada pago confirmado crea una fila nueva de suscripción, así que esta tabla crece
  // tan rápido como `payments` y una sola consulta (tope 1.000) subcontaba activas y MRR.
  const data = await fetchAllRows((from, to) =>
    supabase
      .from('subscriptions')
      .select('status, athlete_id, plans(price, billing_cycle)', { count: 'exact' })
      .eq('club_id', clubId)
      .order('id')
      .range(from, to),
  )

  const stats = { active: 0, paused: 0, cancelled: 0, expired: 0, mrr: 0 }
  const mrrAthletes = new Set<string>()
  for (const s of data ?? []) {
    const st = s.status as keyof typeof stats
    if (st in stats) (stats[st] as number)++
    if (s.status === 'active') {
      const athleteId = s.athlete_id as string
      if (!athleteId || mrrAthletes.has(athleteId)) continue
      mrrAthletes.add(athleteId)

      const planRaw = s.plans as unknown
      const plan = planRaw as { price: number; billing_cycle: string } | null
      if (plan) stats.mrr += monthlyEquivalent(plan.price, plan.billing_cycle)
    }
  }
  return stats
}
