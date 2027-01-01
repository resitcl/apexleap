import { cache } from 'react'
import { assertClubCapability, getClubId } from '@/lib/actions/club-context'
import { addDaysYmd, daysBetweenYmd, paidDay, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { isAnnounced, UNPAID_STATUSES } from '@/lib/payment-status'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { one } from '@/lib/supabase/one'
import { paidBetween } from '@/lib/supabase/paid-between'

/** Alumno al que le toca pagar este mes y todavía no tiene la cuota emitida. */
export type UnbilledQuota = {
  athleteId: string
  athleteName: string
  planName: string | null
  amount: number
  date: string
}

const total = (rows: { amount: unknown }[]) => rows.reduce((sum, row) => sum + Number(row.amount), 0)

const people = (rows: { athlete_id: unknown }[]) => new Set(rows.map((row) => row.athlete_id).filter(Boolean)).size

/**
 * Cobranza del mes en curso y deuda del club. Inicio y Cobros toman las cifras de aquí, para que
 * nunca digan cosas distintas:
 *
 * - Cobrado: lo que se pagó en el mes, sea de la cuota que sea.
 * - Falta: cuotas impagas que vencen en el mes, más las que aún no se emiten.
 * - Vencido: todo lo atrasado, del mes que sea.
 */
export const getCollections = cache(async function getCollections() {
  await assertClubCapability('finances')
  const [clubId, timeZone] = await Promise.all([getClubId(), getClubTimeZone()])
  const supabase = createAdminClient()

  const today = todayYmd(timeZone)
  const month = today.slice(0, 7)
  const start = `${month}-01`
  const nextStart = `${addDaysYmd(start, 31).slice(0, 7)}-01`
  const end = addDaysYmd(nextStart, -1)
  const previousMonth = addDaysYmd(start, -1).slice(0, 7)

  const [paid, unpaid, dueThisMonth, subscriptions] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select('athlete_id, amount, paid_at', { count: 'exact' })
        .eq('club_id', clubId)
        .eq('status', 'paid')
        .or(paidBetween(`${previousMonth}-01`, end, timeZone))
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select('athlete_id, amount, status, due_date, payment_method, notes', { count: 'exact' })
        .eq('club_id', clubId)
        .in('status', UNPAID_STATUSES)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select('athlete_id', { count: 'exact' })
        .eq('club_id', clubId)
        .gte('due_date', start)
        .lte('due_date', end)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('subscriptions')
        .select('athlete_id, next_billing_date, plans(name, price), athletes(name, archived_at)', { count: 'exact' })
        .eq('club_id', clubId)
        .eq('status', 'active')
        .gte('next_billing_date', start)
        .lte('next_billing_date', end)
        .order('id')
        .range(from, to),
    ),
  ])

  const billed = new Set(dueThisMonth.map((p) => p.athlete_id as string))
  const unbilled: UnbilledQuota[] = subscriptions
    .flatMap((s) => {
      const athlete = one<{ name: string; archived_at: string | null }>(s.athletes)
      const plan = one<{ name: string; price: number }>(s.plans)
      // Un plan gratis no emite cuotas.
      if (!s.athlete_id || !athlete || athlete.archived_at || billed.has(s.athlete_id) || !Number(plan?.price)) return []
      return [{
        athleteId: s.athlete_id as string,
        athleteName: athlete.name,
        planName: plan?.name ?? null,
        amount: Number(plan?.price),
        date: s.next_billing_date as string,
      }]
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.athleteName.localeCompare(b.athleteName, 'es'))

  const paidThisMonth = paid.filter((p) => paidDay(p.paid_at, timeZone) >= start)
  const dueUnpaid = unpaid.filter((p) => p.due_date >= start && p.due_date <= end)
  const overdue = unpaid.filter((p) => p.status === 'overdue')
  const oldest = overdue.reduce<string | null>((min, p) => (!min || p.due_date < min ? p.due_date : min), null)

  const collected = total(paidThisMonth)
  const missing = total(dueUnpaid) + total(unbilled)

  return {
    month,
    collected: { amount: collected, payments: paidThisMonth.length, athletes: people(paidThisMonth) },
    previous: { month: previousMonth, amount: total(paid) - collected },
    missing: {
      amount: missing,
      athletes: people([...dueUnpaid, ...unbilled.map((q) => ({ athlete_id: q.athleteId }))]),
    },
    goal: collected + missing,
    // 100 % solo si de verdad no falta nada: 99,6 % redondeado también diría «100 %».
    progress: collected + missing > 0
      ? Math.min(missing > 0 ? 99 : 100, Math.round((collected / (collected + missing)) * 100))
      : 0,
    overdue: {
      amount: total(overdue),
      payments: overdue.length,
      athletes: people(overdue),
      oldestDays: oldest ? daysBetweenYmd(oldest, today) : 0,
    },
    unpaid: unpaid.length,
    /** Alumnos con alguna cuota impaga, vencida o no. */
    debtors: new Set(unpaid.map((p) => p.athlete_id as string)),
    toValidate: unpaid.filter((p) => isAnnounced(p)).length,
    unbilled,
  }
})

/** Lo cobrado en cada uno de los últimos doce meses. El último es el actual y va incompleto. */
export async function getMonthlyIncome() {
  await assertClubCapability('finances')
  const [clubId, timeZone] = await Promise.all([getClubId(), getClubTimeZone()])
  const today = todayYmd(timeZone)
  const keys = [today.slice(0, 7)]
  while (keys.length < 12) keys.unshift(addDaysYmd(`${keys[0]}-01`, -1).slice(0, 7))

  const supabase = createAdminClient()
  const paid = await fetchAllRows((from, to) =>
    supabase
      .from('payments')
      .select('amount, paid_at', { count: 'exact' })
      .eq('club_id', clubId)
      .eq('status', 'paid')
      .or(paidBetween(`${keys[0]}-01`, today, timeZone))
      .order('id')
      .range(from, to),
  )
  const byMonth = new Map(keys.map((month) => [month, 0]))
  for (const p of paid) {
    const month = paidDay(p.paid_at, timeZone).slice(0, 7)
    if (byMonth.has(month)) byMonth.set(month, byMonth.get(month)! + Number(p.amount))
  }
  return keys.map((month) => ({ month, amount: byMonth.get(month)! }))
}

/** Cobranza de los últimos seis meses, para Reportes. El último mes es el actual. */
export async function getCollectionHistory() {
  await assertClubCapability('finances')
  const [clubId, timeZone] = await Promise.all([getClubId(), getClubTimeZone()])
  const supabase = createAdminClient()

  const today = todayYmd(timeZone)
  const current = today.slice(0, 7)
  const keys = [current]
  while (keys.length < 6) keys.unshift(addDaysYmd(`${keys[0]}-01`, -1).slice(0, 7))
  const nextStart = `${addDaysYmd(`${current}-01`, 31).slice(0, 7)}-01`

  const [paidRows, billed, overdue] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select('amount, paid_at, payment_method', { count: 'exact' })
        .eq('club_id', clubId)
        .eq('status', 'paid')
        .or(paidBetween(`${keys[0]}-01`, addDaysYmd(nextStart, -1), timeZone))
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select('amount, status, due_date', { count: 'exact' })
        .eq('club_id', clubId)
        .in('status', [...UNPAID_STATUSES, 'paid'])
        .gte('due_date', `${keys[0]}-01`)
        .lt('due_date', nextStart)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('payments')
        .select('amount, due_date', { count: 'exact' })
        .eq('club_id', clubId)
        .eq('status', 'overdue')
        .order('id')
        .range(from, to),
    ),
  ])

  const paid = paidRows.map((p) => ({ ...p, month: paidDay(p.paid_at, timeZone).slice(0, 7) }))
  const paidNow = paid.filter((p) => p.month === current)
  const byMethod = new Map<string, { amount: unknown }[]>()
  for (const p of paidNow) {
    const method = (p.payment_method as string | null) ?? 'other'
    byMethod.set(method, [...(byMethod.get(method) ?? []), p])
  }

  const age = (p: { due_date: string }) => daysBetweenYmd(p.due_date, today)
  const aging = [
    { label: '1 a 30 días', rows: overdue.filter((p) => age(p) <= 30) },
    { label: '31 a 60 días', rows: overdue.filter((p) => age(p) > 30 && age(p) <= 60) },
    { label: 'Más de 60 días', rows: overdue.filter((p) => age(p) > 60) },
  ]

  return {
    months: keys.map((month) => {
      const due = billed.filter((p) => p.due_date.startsWith(month))
      return {
        month,
        collected: total(paid.filter((p) => p.month === month)),
        /** Cuotas que vencían ese mes, pagadas o no. */
        billed: total(due),
        /** Cuánto de eso sigue impago. */
        unpaid: total(due.filter((p) => UNPAID_STATUSES.includes(p.status))),
      }
    }),
    /** Lo cobrado este mes, del medio más usado al menos usado. */
    methods: [...byMethod]
      .map(([method, rows]) => ({
        method,
        amount: total(rows),
        payments: rows.length,
        share: Math.round((total(rows) / (total(paidNow) || 1)) * 100),
      }))
      .sort((a, b) => b.amount - a.amount),
    aging: aging.map(({ label, rows }) => ({ label, amount: total(rows), payments: rows.length })),
  }
}
