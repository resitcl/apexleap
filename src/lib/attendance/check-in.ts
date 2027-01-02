import { auth } from '@clerk/nextjs/server'
import { getCurrentPerson } from '@/lib/actions/club-context'
import { findAthleteByDocument } from '@/lib/attendance/find-athlete'
import {
  calendarDateInTimeZone,
  closestClass,
  filterSchedulesForVenueCheckInToday,
  haversineMeters,
  venueRequiresGeofence,
  type ScheduleForCheckIn,
} from '@/lib/attendance/clubCheckIn'
import { getProgressNote } from '@/lib/graduations'
import { createAdminClient } from '@/lib/supabase/admin'

/** Lo que se sabe de un código escaneado: el de la sede o, en los impresos antiguos, el id de la sede. */
export type CheckInCode = { qrToken: string } | { venueId: string }
export interface CheckInPerson { id: string; name: string }

/** Quiénes han marcado desde este celular: así la próxima vez basta con escanear. */
export const PEOPLE_COOKIE = 'checkin_people'
const MAX_PEOPLE = 6
/** Con una asistencia hace menos que esto, escanear de nuevo es repetir, no venir a otra clase. */
const SAME_VISIT_HOURS = 3
/** Lo más que se perdona por una ubicación imprecisa, en metros. */
const MAX_SLACK = 100

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export class CheckInError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

export const readPeople = (cookie: string | undefined) => (cookie ?? '').split('.').filter((id) => UUID.test(id)).slice(0, MAX_PEOPLE)
export const withPerson = (people: string[], id: string) => [id, ...people.filter((other) => other !== id)].slice(0, MAX_PEOPLE).join('.')

async function findVenue(code: CheckInCode) {
  if ('venueId' in code && !UUID.test(code.venueId)) return null
  const query = createAdminClient()
    .from('venues')
    .select('id, club_id, name, lat, lng, geofence_radius, clubs(name, timezone)')
    .eq('is_active', true)
  const { data, error } = await ('qrToken' in code ? query.eq('qr_token', code.qrToken) : query.eq('id', code.venueId)).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  const club = data.clubs as unknown as { name: string; timezone: string | null } | null
  return { ...data, clubName: club?.name ?? '', timeZone: club?.timezone ?? 'America/Santiago' }
}

/** La ficha de la cuenta con sesión iniciada, si sigue inscrita en esta academia. */
async function findMyAthleteId(clubId: string): Promise<string | null> {
  const { userId } = await auth()
  if (!userId) return null
  const [{ data: member }, { athleteId }] = await Promise.all([
    createAdminClient().from('user_clubs').select('role').eq('user_id', userId).eq('club_id', clubId).eq('is_active', true).maybeSingle(),
    getCurrentPerson(clubId),
  ])
  return member ? athleteId : null
}

/** Si la academia ya tiene una sede con su código listo para marcar. */
export async function hasCheckInCode(clubId: string): Promise<boolean> {
  const { data } = await createAdminClient()
    .from('venues')
    .select('lat, lng, geofence_radius')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .not('qr_token', 'is', null)
  return (data ?? []).some(venueRequiresGeofence)
}

const ATHLETE = 'id, name, status, health_status'

/** Lo que necesita la pantalla que abre el código; `null` si el código ya no sirve. */
export async function openCheckIn(code: CheckInCode, remembered: string[]) {
  const venue = await findVenue(code)
  if (!venue) return null
  const [mine, { userId }] = await Promise.all([findMyAthleteId(venue.club_id), auth()])
  const ids = [...new Set([...(mine ? [mine] : []), ...remembered])]
  const { data, error } = ids.length > 0
    ? await createAdminClient().from('athletes').select('id, name').eq('club_id', venue.club_id).is('archived_at', null).in('id', ids)
    : { data: [], error: null }
  if (error) throw new Error(error.message)
  return {
    place: [venue.clubName, venue.name].filter(Boolean).join(', '),
    needsLocation: venueRequiresGeofence(venue),
    signedIn: !!userId,
    /** Adónde volver: la app instalada no tiene botón de atrás. Sin sesión no hay adónde. */
    home: mine ? '/dashboard/athlete' : userId ? '/dashboard' : null,
    people: ids.flatMap((id) => (data as CheckInPerson[]).find((person) => person.id === id) ?? []),
  }
}

export interface CheckInRequest {
  code: CheckInCode
  /** Alguien que ya marcó desde este celular. Sin esto ni documento, la cuenta con sesión iniciada. */
  person?: string
  document?: string
  position?: { lat: number; lng: number; accuracy?: number }
  /** La clase elegida a mano. Sin ella, la que empieza más cerca de esta hora. */
  scheduleId?: string
  /** La asistencia recién marcada que pasa a ser de esa clase, en vez de sumar otra. */
  replaces?: string
}

/** Marca la asistencia de quien escaneó. Lanza `CheckInError` con lo que se le muestra si no se puede. */
export async function checkIn({ code, person, document, position, scheduleId, replaces }: CheckInRequest, remembered: string[]) {
  const supabase = createAdminClient()
  const venue = await findVenue(code)
  if (!venue) throw new CheckInError('Este código ya no sirve. Pide uno nuevo a la administración.', 404)
  const { timeZone } = venue

  if (venueRequiresGeofence(venue)) {
    if (!position) throw new CheckInError('Debes permitir el acceso a tu ubicación para registrar asistencia.')
    const radius = Number(venue.geofence_radius)
    const distance = haversineMeters(position.lat, position.lng, Number(venue.lat), Number(venue.lng))
    if (distance - Math.min(position.accuracy ?? 0, MAX_SLACK) > radius) {
      throw new CheckInError(`Estás a ${Math.round(distance)} m de la sede y el máximo es ${radius} m. Acércate e inténtalo de nuevo.`, 403)
    }
  } else if ('qrToken' in code) {
    throw new CheckInError('Esta sede todavía no tiene su ubicación configurada. Avisa a la administración.')
  }

  const loadAthlete = async (id: string) =>
    (await supabase.from('athletes').select(ATHLETE).eq('id', id).eq('club_id', venue.club_id).is('archived_at', null).maybeSingle()).data
  let athlete: { id: string; name: string; status: string; health_status: string | null } | null
  if (document) {
    athlete = await findAthleteByDocument(supabase, venue.club_id, document)
    if (!athlete) throw new CheckInError('No encontramos a nadie con ese documento. Revísalo o avisa a la administración.', 404)
  } else {
    const mine = person && remembered.includes(person) ? person : await findMyAthleteId(venue.club_id)
    athlete = mine && (!person || person === mine) ? await loadAthlete(mine) : null
    if (!athlete) throw new CheckInError('Tu cuenta no está inscrita aquí. Marca con tu RUT o avisa a la administración.', 403)
  }
  if (athlete.status !== 'active') throw new CheckInError('Tu inscripción no está activa. Habla con la administración.', 403)
  if (athlete.health_status === 'injured') throw new CheckInError('Tienes una lesión registrada. Habla con la administración antes de entrenar.', 403)

  const now = new Date()
  const today = calendarDateInTimeZone(now, timeZone)
  const [schedules, recent] = await Promise.all([
    supabase
      .from('schedules')
      .select('id, name, day_of_week, start_time, end_time, start_date, end_date')
      .eq('club_id', venue.club_id)
      .eq('venue_id', venue.id)
      .eq('is_active', true),
    supabase
      .from('attendance')
      .select('id, checked_in_at, schedule_id')
      .eq('athlete_id', athlete.id)
      .gte('checked_in_at', new Date(now.getTime() - 40 * 3_600_000).toISOString())
      .order('checked_in_at', { ascending: false }),
  ])
  // Sin saber si ya marcó, se podría contar dos veces.
  if (schedules.error || recent.error) throw new Error((schedules.error ?? recent.error)!.message)

  const all = schedules.data as ScheduleForCheckIn[]
  const classes = filterSchedulesForVenueCheckInToday(all, now, timeZone)
  const marked = recent.data.filter((row) => calendarDateInTimeZone(new Date(row.checked_in_at), timeZone) === today)
  const isMarked = (id: string) => marked.some((row) => row.schedule_id === id)
  const free = classes.filter(({ id }) => !isMarked(id))

  const result = (already: boolean, schedule: { id: string; name: string } | null, attendanceId?: string) => ({
    already,
    person: athlete.id,
    athleteName: athlete.name,
    venueName: venue.name,
    scheduleName: schedule?.name ?? null,
    attendanceId,
    others: free.filter(({ id }) => id !== schedule?.id).map(({ id, name, start_time, end_time }) => ({ id, name, start_time, end_time })),
  })

  let schedule: ScheduleForCheckIn | null
  if (scheduleId) {
    schedule = classes.find(({ id }) => id === scheduleId) ?? null
    if (!schedule) throw new CheckInError('Esa clase ya terminó o ya no está. Avisa a tu profesor.', 404)
    if (isMarked(scheduleId)) return result(true, schedule)
  } else {
    schedule = closestClass(free, now, timeZone)
    const last = marked[0]
    const sameVisit = last && now.getTime() - new Date(last.checked_in_at).getTime() < SAME_VISIT_HOURS * 3_600_000
    if (last && (sameVisit || !schedule)) return result(true, all.find(({ id }) => id === last.schedule_id) ?? null)
  }

  let attendanceId: string
  if (replaces) {
    if (!marked.some(({ id }) => id === replaces)) throw new CheckInError('No encontramos tu asistencia de hoy. Escanea el código de nuevo.', 404)
    const { error } = await supabase.from('attendance').update({ schedule_id: schedule!.id }).eq('id', replaces).eq('athlete_id', athlete.id)
    if (error) throw new Error(error.message)
    attendanceId = replaces
  } else {
    const { data, error } = await supabase
      .from('attendance')
      .insert({
        club_id: venue.club_id,
        athlete_id: athlete.id,
        schedule_id: schedule?.id ?? null,
        checked_in_at: now.toISOString(),
        check_in_lat: position?.lat ?? null,
        check_in_lng: position?.lng ?? null,
        is_valid: true,
      })
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    attendanceId = data.id
  }

  return {
    ...result(false, schedule, attendanceId),
    // La asistencia ya quedó guardada: si esto falla, solo se deja de mostrar.
    progress: await getProgressNote(venue.club_id, athlete.id).catch((err) => {
      console.error('[asistencia] progreso:', err)
      return null
    }),
  }
}
