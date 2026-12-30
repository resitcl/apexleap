import { eventTypeLabel } from '@/components/calendar/format'
import { competitionType } from '@/components/competitions/labels'
import { getClubId } from '@/lib/actions/club-context'
import { getEvents } from '@/lib/actions/events'
import { addDaysYmd, parseYmd } from '@/lib/billing-utils'
import { formatDay } from '@/lib/format'
import { tournamentIdIn } from '@/lib/smoothcomp'
import { createAdminClient } from '@/lib/supabase/admin'

export type ClubClass = {
  id: string
  name: string
  day_of_week: number[] | null
  start_time: string
  end_time: string
  venues: { name: string } | null
}

/** Las clases del club día por día, desde `today` (la fecha del club). */
export async function getUpcomingClasses(today: string, days = 7): Promise<{ date: string; classes: ClubClass[] }[]> {
  const { data, error } = await createAdminClient()
    .from('schedules')
    .select('id, name, day_of_week, start_time, end_time, venues(name)')
    .eq('club_id', await getClubId())
    .eq('is_active', true)
    .order('start_time')
  // Sin esto, una falla se leería como que el club no tiene clases.
  if (error) throw new Error(error.message)
  const classes = data as unknown as ClubClass[]

  return Array.from({ length: days }, (_, i) => {
    const date = addDaysYmd(today, i)
    const weekday = parseYmd(date).getDay()
    return { date, classes: classes.filter((c) => c.day_of_week?.includes(weekday)) }
  })
}

export type ClubEvent = {
  id: string
  date: string
  name: string
  detail: string
  time: string | null
  /** Donde se ve más: en los campeonatos de Smoothcomp, su página. */
  href?: string
}

const until = (start: string, end: string | null) =>
  !!end && end > start && `hasta el ${formatDay(end, { day: 'numeric', month: 'long' })}`

/** Eventos del club que ven los alumnos y competencias de los próximos 30 días, por fecha. */
export async function getUpcomingEvents(today: string): Promise<ClubEvent[]> {
  const clubId = await getClubId()
  const [events, competitions] = await Promise.all([
    getEvents({ from: today }).catch(() => []),
    createAdminClient()
      .from('competitions')
      .select('id, name, type, start_date, end_date, location')
      .eq('club_id', clubId)
      .gte('start_date', today)
      .lte('start_date', addDaysYmd(today, 30))
      .order('start_date')
      .limit(10),
  ])

  return [
    ...events
      .filter((e) => e.is_visible_to_athletes !== false)
      .map((e) => {
        const type = eventTypeLabel(e.event_type)
        return {
          id: e.id,
          date: e.event_date,
          name: e.name,
          detail: [type !== 'Evento' && type, e.location, until(e.event_date, e.end_date)].filter(Boolean).join(', '),
          time: e.start_time?.slice(0, 5) ?? null,
          href: e.event_type === 'tournament' && tournamentIdIn(e.description) ? e.description : undefined,
        }
      }),
    ...(competitions.data ?? []).map((c) => ({
      id: c.id,
      date: c.start_date,
      name: c.name,
      detail: [competitionType(c.type), c.location, until(c.start_date, c.end_date)].filter(Boolean).join(', '),
      time: null,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
}

/** Cómo se nombran las clases en este deporte. */
export function classNoun(session: string): { next: string; one: string; many: string } {
  if (session === 'Entrenamiento') return { next: 'Próximo entrenamiento', one: 'entrenamiento', many: 'entrenamientos' }
  if (session === 'WOD') return { next: 'Próximo WOD', one: 'WOD', many: 'WOD' }
  return { next: 'Próxima clase', one: 'clase', many: 'clases' }
}
