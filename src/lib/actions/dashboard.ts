'use server'

import { auth, clerkClient } from '@clerk/nextjs/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getClubId } from '@/lib/actions/club-context'
import { getClubTimeZone } from '@/lib/club-timezone'
import { dayRangeInTimeZone, nowInTimeZone, todayYmd } from '@/lib/billing-utils'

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

  const [athletesRes, overdueRes, attendanceTodayRes, sessionsRes, monthAttRes] = await Promise.all([
    supabase
      .from('athletes')
      .select('id, name, health_status, status, photo_url, notes, birth_date')
      .eq('club_id', clubId)
      .eq('status', 'active')
      .is('archived_at', null)
      .order('name'),

    supabase
      .from('payments')
      .select('athlete_id')
      .eq('club_id', clubId)
      .eq('status', 'overdue'),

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

  const overdueIds = new Set((overdueRes.data ?? []).map((p) => p.athlete_id))
  const monthAttCounts = (monthAttRes.data ?? []).reduce<Record<string, number>>((acc, r) => {
    acc[r.athlete_id] = (acc[r.athlete_id] ?? 0) + 1
    return acc
  }, {})

  const athletes = (athletesRes.data ?? []).map((a) => {
    const isOverdue = overdueIds.has(a.id)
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

export async function getAthletePortal() {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const supabase = createAdminClient()
  const clubId = await getClubId()

  // Use Clerk to get user email (normalizado igual que el resto de lookups: sin esto, un email
  // con mayúsculas distintas a athletes.email hacía que el home no encontrara el perfil aunque
  // la navegación sí lo encontrara — "no veo mi perfil pero aparezco en el club").
  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null

  // Días del club: con los del servidor (UTC), de noche el portal ya mostraba las clases de mañana.
  const timeZone = await getClubTimeZone()
  const today = todayYmd(timeZone)
  const day = dayRangeInTimeZone(today, today, timeZone)
  const monthStart = dayRangeInTimeZone(`${today.slice(0, 7)}-01`, today, timeZone).start
  const todayDow = nowInTimeZone(timeZone).getDay()

  const { data: byUserId } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .eq('user_id', userId)
    .is('archived_at', null)
    .limit(1)

  let athleteId = byUserId?.[0]?.id ?? null

  if (!athleteId && email) {
    const { data: athletesByEmail } = await supabase
      .from('athletes')
      .select('id')
      .eq('club_id', clubId)
      .eq('email', email)
      .is('archived_at', null)
      .limit(1)
    athleteId = athletesByEmail?.[0]?.id ?? null
  }

  if (!athleteId) {
    const [attTodayRes, sessionsRes] = await Promise.all([
      supabase.from('attendance').select('id, is_valid, checked_in_at, athletes(id, name, health_status)').eq('club_id', clubId).gte('checked_in_at', day.start).lt('checked_in_at', day.end).order('checked_in_at', { ascending: false }).limit(20),
      supabase.from('schedules').select('id, name, start_time, end_time, capacity').eq('club_id', clubId).eq('is_active', true).contains('day_of_week', [todayDow]).order('start_time').limit(10),
    ])
    return {
      athlete: null,
      attendanceToday: attTodayRes.data ?? [],
      sessions: (sessionsRes.data ?? []).map((s) => ({ id: s.id, name: s.name, start_time: s.start_time as string, end_time: s.end_time as string, capacity: s.capacity as number | null })),
      monthCheckIns: 0,
      weeklyCheckIns: [] as number[],
      semaforo: 'green' as const,
      upcomingComps: [],
    }
  }

  const [athleteRes, attTodayRes, monthAttRes, sessionsRes, rostersRes, weeklyAttRes] = await Promise.all([
    supabase.from('athletes').select('*, subscriptions(id, status, start_date, end_date, plans(id, name, price, billing_cycle)), payments(id, concept, amount, status, due_date, paid_at), documents(id, name, status, expiry_date)').eq('id', athleteId).eq('club_id', clubId).single(),
    supabase.from('attendance').select('id, is_valid, checked_in_at').eq('club_id', clubId).eq('athlete_id', athleteId).gte('checked_in_at', day.start).lt('checked_in_at', day.end),
    supabase.from('attendance').select('id, is_valid').eq('club_id', clubId).eq('athlete_id', athleteId).gte('checked_in_at', monthStart),
    supabase.from('schedules').select('id, name, start_time, end_time, capacity').eq('club_id', clubId).eq('is_active', true).contains('day_of_week', [todayDow]).order('start_time').limit(10),
    supabase.from('rosters').select('id, competitions(id, name, type, start_date, location)').eq('athlete_id', athleteId),
    supabase.from('attendance').select('checked_in_at').eq('club_id', clubId).eq('athlete_id', athleteId).eq('is_valid', true).gte('checked_in_at', new Date(Date.now() - 56 * 86_400_000).toISOString()).order('checked_in_at'),
  ])

  const athlete = athleteRes.data
  const overduePayments = ((athlete as { payments?: { status: string }[] } | null)?.payments ?? []).filter((p) => p.status === 'overdue')
  const semaforo: 'green' | 'yellow' | 'red' =
    athlete?.health_status === 'injured' || overduePayments.length > 0 ? 'red' :
    athlete?.health_status === 'observation' ? 'yellow' : 'green'

  const monthCheckIns = (monthAttRes.data ?? []).filter((r) => r.is_valid).length

  // Weekly check-ins for last 8 weeks (index 0 = oldest, 7 = this week)
  const todayMs = Date.parse(day.end) - 1
  const weeklyCheckIns: number[] = Array(8).fill(0)
  for (const rec of weeklyAttRes.data ?? []) {
    const daysAgo = Math.floor((todayMs - new Date(rec.checked_in_at).getTime()) / 86_400_000)
    const weekIdx = 7 - Math.floor(daysAgo / 7)
    if (weekIdx >= 0 && weekIdx < 8) weeklyCheckIns[weekIdx]++
  }

  type RosterComp = { id: string; name: string; type: string; start_date: string; location: string | null }
  const upcomingComps = (rostersRes.data ?? []).flatMap((r) => {
    const raw = (r as unknown as { competitions: RosterComp | RosterComp[] | null }).competitions
    const comp = Array.isArray(raw) ? raw[0] ?? null : raw
    if (!comp || comp.start_date < today) return []
    return [comp]
  }).sort((a, b) => a.start_date.localeCompare(b.start_date))

  return {
    athlete,
    attendanceToday: attTodayRes.data ?? [],
    sessions: (sessionsRes.data ?? []).map((s) => ({ id: s.id, name: s.name, start_time: s.start_time as string, end_time: s.end_time as string, capacity: s.capacity as number | null })),
    monthCheckIns,
    weeklyCheckIns,
    semaforo,
    upcomingComps,
  }
}
