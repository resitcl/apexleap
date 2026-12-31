'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { getClubId, getCurrentPerson } from '@/lib/actions/club-context'
import { getWeeklyRhythm } from '@/lib/attendance/rhythm'
import { getClubTimeZone } from '@/lib/club-timezone'
import { dayRangeInTimeZone, nowInTimeZone, todayYmd } from '@/lib/billing-utils'
import { getDebtorIds } from '@/lib/debtors'

export async function getCoachDashboard() {
  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Días del club: con la hora del servidor (UTC), desde las 20–21 h la pantalla mostraba las
  // sesiones de mañana y dejaba fuera a quienes ya habían marcado.
  const timeZone = await getClubTimeZone()
  const now = nowInTimeZone(timeZone)
  const today = todayYmd(timeZone)
  const day = dayRangeInTimeZone(today, today, timeZone)
  const monthStart = dayRangeInTimeZone(`${today.slice(0, 7)}-01`, today, timeZone).start
  const todayDow = now.getDay()

  const [athletesRes, debtorIds, attendanceTodayRes, sessionsRes, monthAttRes] = await Promise.all([
    supabase
      .from('athletes')
      .select('id, name, health_status, status, photo_url, notes, birth_date')
      .eq('club_id', clubId)
      .eq('status', 'active')
      .is('archived_at', null)
      .order('name'),

    getDebtorIds(clubId),

    supabase
      .from('attendance')
      .select('id, athlete_id, is_valid, checked_in_at, schedule_id, athletes(id, name, health_status, photo_url)')
      .eq('club_id', clubId)
      .gte('checked_in_at', day.start)
      .lt('checked_in_at', day.end)
      .order('checked_in_at', { ascending: false }),

    supabase
      .from('schedules')
      .select('id, name, start_time, end_time, capacity, coach_id')
      .eq('club_id', clubId)
      .eq('is_active', true)
      .contains('day_of_week', [todayDow])
      .order('start_time'),

    supabase
      .from('attendance')
      .select('athlete_id')
      .eq('club_id', clubId)
      .eq('is_valid', true)
      .gte('checked_in_at', monthStart),
  ])

  const monthAttCounts = (monthAttRes.data ?? []).reduce<Record<string, number>>((acc, r) => {
    acc[r.athlete_id] = (acc[r.athlete_id] ?? 0) + 1
    return acc
  }, {})

  const athletes = (athletesRes.data ?? []).map((a) => {
    const isOverdue = debtorIds.has(a.id)
    const isInjured = a.health_status === 'injured'
    const isObservation = a.health_status === 'observation'
    const semaforo: 'green' | 'yellow' | 'red' = isInjured || isOverdue ? 'red' : isObservation ? 'yellow' : 'green'
    return {
      ...a,
      semaforo,
      monthCheckIns: monthAttCounts[a.id] ?? 0,
    }
  })

  const checkedInTodayIds = new Set(
    (attendanceTodayRes.data ?? []).filter((a) => a.is_valid).map((a) => a.athlete_id)
  )

  const sessions = (sessionsRes.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    start_time: s.start_time as string,
    end_time: s.end_time as string,
    capacity: s.capacity as number | null,
  }))

  const nowTime = now.toTimeString().slice(0, 5)
  const nextSession = sessions.find((s) => s.start_time >= nowTime) ?? sessions[sessions.length - 1] ?? null

  return {
    athletes,
    checkedInTodayIds: [...checkedInTodayIds],
    attendanceToday: attendanceTodayRes.data ?? [],
    sessions,
    nextSession,
    semaforoCount: {
      green: athletes.filter((a) => a.semaforo === 'green').length,
      yellow: athletes.filter((a) => a.semaforo === 'yellow').length,
      red: athletes.filter((a) => a.semaforo === 'red').length,
    },
  }
}

/** El inicio de quien tiene la sesión abierta: su ficha, con su plan y sus documentos, y cuánto ha venido. */
export async function getAthletePortal() {
  const { clubId, athleteId } = await getCurrentPerson()
  if (!athleteId) return { athlete: null, monthCheckIns: 0, perWeek: 0 }

  const supabase = createAdminClient()
  // Días del club: con los del servidor (UTC), la última noche del mes ya contaba como el mes siguiente.
  const timeZone = await getClubTimeZone()
  const today = todayYmd(timeZone)
  const monthStart = dayRangeInTimeZone(`${today.slice(0, 7)}-01`, today, timeZone).start

  const [athleteRes, monthRes, rhythm] = await Promise.all([
    supabase.from('athletes').select('*, subscriptions(id, status, start_date, end_date, plans(id, name, price, billing_cycle)), documents(id, name, status, expiry_date)').eq('id', athleteId).eq('club_id', clubId).single(),
    supabase.from('attendance').select('id', { count: 'exact', head: true }).eq('club_id', clubId).eq('athlete_id', athleteId).eq('is_valid', true).gte('checked_in_at', monthStart),
    getWeeklyRhythm(clubId, athleteId, timeZone),
  ])
  if (athleteRes.error) throw new Error(athleteRes.error.message)

  return { athlete: athleteRes.data, monthCheckIns: monthRes.count ?? 0, perWeek: rhythm ?? 0 }
}
