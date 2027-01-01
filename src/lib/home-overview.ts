import { getSidebarAlerts } from '@/lib/actions/alerts'
import { getClubId, getClubSportType, hasClubCapability } from '@/lib/actions/club-context'
import { dedupeAthletes, isAbsent, lacksEmergencyContact } from '@/lib/athlete-rules'
import { calendarDateInTimeZone } from '@/lib/attendance/clubCheckIn'
import { isBjj } from '@/lib/belt-progression'
import { addDaysYmd, nowInTimeZone, startOfDayInTimeZone, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { getCollections, getMonthlyIncome } from '@/lib/collections'
import { getClubProgression, getGraduationList, isReady } from '@/lib/graduations'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

export type ClassToday = {
  id: string
  name: string
  venue: string | null
  start: string
  end: string
  attendance: number
  ended: boolean
}

export type UpcomingItem = { key: string; date: string; title: string; detail: string; href: string }

const hhmm = (time: string | null) => time?.slice(0, 5) ?? null

/** En jiu-jitsu, quiénes ya tienen las clases para graduarse. `null` en otros deportes o si no se pudo calcular. */
async function getGraduationTasks() {
  if (!isBjj(await getClubSportType())) return null
  try {
    const [{ isSet }, rows] = await Promise.all([getClubProgression(), getGraduationList()])
    return { isSet, ready: rows.filter(isReady).map((row) => row.name) }
  } catch (err) {
    console.error('[inicio] no se pudieron calcular las graduaciones:', err)
    return null
  }
}

/**
 * Todo lo que muestra el Inicio. Los días son los del club, no los del servidor, y los montos vienen
 * de `getCollections`: quien no puede ver las finanzas recibe `money: null`.
 */
export async function getHomeOverview() {
  const [clubId, timeZone, canSeeMoney] = await Promise.all([
    getClubId(), getClubTimeZone(), hasClubCapability('finances'),
  ])
  const supabase = createAdminClient()

  const today = todayYmd(timeZone)
  const now = nowInTimeZone(timeZone)
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const startsAt = (ymd: string) => startOfDayInTimeZone(ymd, timeZone)
  const weekStart = addDaysYmd(today, -6)
  const nextWeek = addDaysYmd(today, 7)

  const [
    alerts, records, attendance, schedules, subscriptions, expiredDocuments, events, competitions, matches, money, graduations, income,
  ] = await Promise.all([
    // El armazón ya pidió estos conteos: así el Inicio dice lo mismo que las pestañas.
    getSidebarAlerts(),
    fetchAllRows((from, to) =>
      supabase
        .from('athletes')
        .select('id, user_id, email, name, status, created_at, emergency_contact, emergency_phone, attendance(checked_in_at)', { count: 'exact' })
        .eq('club_id', clubId)
        .is('archived_at', null)
        // De cada alumno, solo su última asistencia.
        .order('checked_in_at', { referencedTable: 'attendance', ascending: false })
        .limit(1, { referencedTable: 'attendance' })
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('attendance')
        .select('schedule_id, checked_in_at', { count: 'exact' })
        .eq('club_id', clubId)
        .eq('is_valid', true)
        .gte('checked_in_at', startsAt(weekStart).toISOString())
        .order('id')
        .range(from, to),
    ),
    supabase
      .from('schedules')
      .select('id, name, start_date, end_date, start_time, end_time, venues(name)')
      .eq('club_id', clubId)
      .eq('is_active', true)
      .contains('day_of_week', [now.getDay()])
      .order('start_time'),
    fetchAllRows((from, to) =>
      supabase
        .from('subscriptions')
        .select('athlete_id, end_date', { count: 'exact' })
        .eq('club_id', clubId)
        .eq('status', 'active')
        .order('id')
        .range(from, to),
    ),
    supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .or(`status.eq.expired,expiry_date.lt.${today}`),
    supabase
      .from('club_events')
      .select('id, name, event_date, start_time, location')
      .eq('club_id', clubId)
      // Uno de varios días sigue aquí hasta que termina.
      .or(`event_date.gte.${today},end_date.gte.${today}`)
      .order('event_date')
      .limit(4),
    supabase
      .from('competitions')
      .select('id, name, start_date, location')
      .eq('club_id', clubId)
      .neq('status', 'cancelled')
      .gte('start_date', today)
      .order('start_date')
      .limit(4),
    supabase
      .from('matches')
      .select('id, opponent, match_date, match_time, location, is_home')
      .eq('club_id', clubId)
      .neq('status', 'cancelled')
      .gte('match_date', today)
      .order('match_date')
      .limit(4),
    canSeeMoney ? getCollections() : null,
    getGraduationTasks(),
    // Solo adorna la parte alta: si falla, el Inicio se muestra igual.
    canSeeMoney ? getMonthlyIncome().catch(() => null) : null,
  ])

  const athletes = dedupeAthletes(records)
  const active = athletes.filter((a) => a.status === 'active')
  const withPlan = new Set(subscriptions.map((s) => s.athlete_id as string))

  const monthStart = startsAt(`${today.slice(0, 7)}-01`).getTime()
  const lastAttendance = (a: (typeof athletes)[number]) =>
    (a.attendance as { checked_in_at: string }[] | null)?.[0]?.checked_in_at

  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDaysYmd(weekStart, i), count: 0 }))
  const byClass = new Map<string, number>()
  for (const record of attendance) {
    const date = calendarDateInTimeZone(new Date(record.checked_in_at), timeZone)
    const day = days.find((d) => d.date === date)
    if (day) day.count += 1
    if (date === today && record.schedule_id) {
      byClass.set(record.schedule_id, (byClass.get(record.schedule_id) ?? 0) + 1)
    }
  }

  // Fuera de su período tampoco se puede marcar asistencia (ver `clubCheckIn`).
  const current = (schedules.data ?? []).filter((s) => s.start_date <= today && (!s.end_date || s.end_date >= today))
  const classes: ClassToday[] = current.map((s) => {
    const venue = (Array.isArray(s.venues) ? s.venues[0] : s.venues) as { name: string } | null | undefined
    const end = hhmm(s.end_time) ?? ''
    return {
      id: s.id,
      name: s.name,
      venue: venue?.name ?? null,
      start: hhmm(s.start_time) ?? '',
      end,
      attendance: byClass.get(s.id) ?? 0,
      ended: end <= clock,
    }
  })

  const place = (time: string | null, location: string | null) => [hhmm(time), location].filter(Boolean).join(', ')
  const upcoming: UpcomingItem[] = [
    ...(events.data ?? []).map((e) => ({
      key: `event-${e.id}`, date: e.event_date as string, title: e.name as string,
      detail: place(e.start_time, e.location), href: '/dashboard/calendar',
    })),
    ...(competitions.data ?? []).map((c) => ({
      key: `competition-${c.id}`, date: c.start_date as string, title: c.name as string,
      detail: c.location ?? '', href: `/dashboard/competitions/${c.id}`,
    })),
    ...(matches.data ?? []).map((m) => ({
      key: `match-${m.id}`, date: m.match_date as string, title: m.opponent ? `Partido con ${m.opponent}` : 'Partido',
      detail: place(m.match_time, m.location), href: `/dashboard/matches/${m.id}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)

  return {
    today,
    athletes: {
      total: athletes.length,
      active: active.length,
      newThisMonth: active.filter((a) => new Date(a.created_at).getTime() >= monthStart).length,
    },
    attendance: { today: days[6].count, days },
    classes,
    upcoming,
    money,
    income,
    pending: {
      requests: alerts.pendingEnrollments,
      endingSubscriptions: subscriptions
        .map((s) => s.end_date as string | null)
        .filter((end): end is string => !!end && end >= today && end <= nextWeek)
        .sort(),
      expiringDocuments: alerts.expiringSoonDocs,
      expiredDocuments: expiredDocuments.count ?? 0,
      withoutPlan: active.filter((a) => !withPlan.has(a.id) && !money?.debtors.has(a.id)).length,
      absent: active.filter((a) => isAbsent(lastAttendance(a), today, timeZone)).length,
      graduations,
      withoutEmergencyContact: active.filter(lacksEmergencyContact).length,
    },
  }
}
