import { cache } from 'react'
import { addDaysYmd, daysBetweenYmd, startOfDayInTimeZone, todayYmd } from '@/lib/billing-utils'
import { createAdminClient } from '@/lib/supabase/admin'
import { calendarDateInTimeZone } from './clubCheckIn'

const WEEKS = 8

/**
 * Cuántas clases hace por semana: el promedio de las últimas ocho o, si lleva menos tiempo viniendo, desde la primera.
 * `null` si nunca ha marcado asistencia.
 */
export const getWeeklyRhythm = cache(async function getWeeklyRhythm(clubId: string, athleteId: string, timeZone: string): Promise<number | null> {
  const today = todayYmd(timeZone)
  const since = startOfDayInTimeZone(addDaysYmd(today, -7 * WEEKS + 1), timeZone).toISOString()
  const visits = (columns: string, options?: { count: 'exact'; head: true }) => createAdminClient()
    .from('attendance').select(columns, options).eq('club_id', clubId).eq('athlete_id', athleteId).eq('is_valid', true)

  const [first, recent] = await Promise.all([
    visits('checked_in_at').order('checked_in_at').limit(1).maybeSingle<{ checked_in_at: string }>(),
    visits('id', { count: 'exact', head: true }).gte('checked_in_at', since),
  ])
  const error = first.error ?? recent.error
  if (error) throw new Error(error.message)
  if (!first.data) return null

  const days = daysBetweenYmd(calendarDateInTimeZone(new Date(first.data.checked_in_at), timeZone), today) + 1
  return (recent.count ?? 0) / Math.min(WEEKS, Math.max(1, days / 7))
})
