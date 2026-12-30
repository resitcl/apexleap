import { cache } from 'react'
import { assertClubStaff, getClubId, getClubInfo, resolveCurrentAthleteIdInClub } from '@/lib/actions/club-context'
import { dedupeAthletes } from '@/lib/athlete-rules'
import {
  beltProgress,
  countClasses,
  countingFrom,
  isBjj,
  mostClassesInAStep,
  progressHeadline,
  readBeltProgression,
  readGraduations,
  readRank,
  unregisteredClasses,
  yearAge,
  type BeltProgress,
  type BeltProgression,
  type Rank,
} from '@/lib/belt-progression'
import { addDaysYmd, startOfDayInTimeZone, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

type Meta = Record<string, unknown> | null

/**
 * Las clases que pide cada paso en el club. `isSet` es falso hasta que el profesor las guarda: mientras
 * tanto son los valores iniciales, y los alumnos no ven metas que nadie aprobó.
 */
export const getClubProgression = cache(async function getClubProgression(): Promise<{ settings: BeltProgression; isSet: boolean }> {
  const { settings } = await getClubInfo()
  return { settings: readBeltProgression(settings.belt_progression), isSet: !!settings.belt_progression }
})

// ─── El equipo: todos los alumnos ────────────────────────────────────────────

export type GraduationRow = {
  id: string
  name: string
  photoUrl: string | null
  /** `null` si falta registrar su cinturón. */
  rank: Rank | null
  /** `null` si no tiene cinturón registrado o es negro, que no avanza por clases. */
  progress: BeltProgress | null
  graduatedOn: string | null
}

/** Los alumnos activos con su avance; primero quienes están más cerca de su próximo paso. */
export async function getGraduationList(): Promise<GraduationRow[]> {
  await assertClubStaff()
  const [clubId, timeZone, { settings }] = await Promise.all([getClubId(), getClubTimeZone(), getClubProgression()])
  const today = todayYmd(timeZone)

  const rows = await fetchAllRows((from, to) =>
    createAdminClient()
      .from('athletes')
      .select('id, user_id, email, name, photo_url, birth_date, technical_meta, attendance(checked_in_at)', { count: 'exact' })
      .eq('club_id', clubId)
      .eq('status', 'active')
      .is('archived_at', null)
      .eq('attendance.is_valid', true)
      // Basta con las que pide el paso más largo: más no cambian si alguien está listo.
      .order('checked_in_at', { referencedTable: 'attendance', ascending: false })
      .limit(mostClassesInAStep(settings), { referencedTable: 'attendance' })
      .order('id')
      .range(from, to),
  )

  return dedupeAthletes(rows)
    .map((row): GraduationRow => {
      const meta = row.technical_meta as Meta
      const visits = ((row.attendance ?? []) as { checked_in_at: string }[]).map((a) => a.checked_in_at)
      const rank = readRank(meta)
      return {
        id: row.id,
        name: row.name,
        photoUrl: row.photo_url,
        rank,
        progress: rank && beltProgress(rank, countClasses(meta, visits, settings, timeZone), settings, yearAge(row.birth_date, today)),
        graduatedOn: readGraduations(meta).at(-1)?.date ?? null,
      }
    })
    .sort((a, b) => distance(a) - distance(b) || a.name.localeCompare(b.name, 'es'))
}

/** Clases que faltan, para ordenar. Al final quienes esperan la edad, los cinturones negros y los sin registrar. */
function distance({ rank, progress }: GraduationRow): number {
  if (!rank) return 10_000
  if (!progress) return 9_000
  return progress.waitsForAge ? 8_000 : progress.next.left
}

export const isReady = (row: GraduationRow) => !!row.progress?.ready
export const isAlmostReady = (row: GraduationRow) => !!row.progress?.isNear

// ─── El alumno ───────────────────────────────────────────────────────────────

const RHYTHM_WEEKS = 8

type ClubRules = { clubId: string; timeZone: string; settings: BeltProgression; isSet: boolean }

async function loadBeltStatus(athleteId: string, { clubId, timeZone, settings, isSet }: ClubRules) {
  const supabase = createAdminClient()
  const today = todayYmd(timeZone)
  const { data: athlete, error } = await supabase
    .from('athletes').select('technical_meta, birth_date').eq('id', athleteId).eq('club_id', clubId).single()
  if (error) throw new Error(error.message)

  const meta = athlete.technical_meta as Meta
  const visitsSince = (ymd: string | null) => {
    const query = supabase
      .from('attendance').select('id', { count: 'exact', head: true })
      .eq('club_id', clubId).eq('athlete_id', athleteId).eq('is_valid', true)
    return ymd ? query.gte('checked_in_at', startOfDayInTimeZone(ymd, timeZone).toISOString()) : query
  }
  const [counted, recent] = await Promise.all([
    visitsSince(countingFrom(meta, settings)),
    visitsSince(addDaysYmd(today, -7 * RHYTHM_WEEKS + 1)),
  ])
  if (counted.error) throw new Error(counted.error.message)

  const rank = readRank(meta)
  const classes = unregisteredClasses(meta) + (counted.count ?? 0)
  return {
    rank,
    /** El profesor ya definió las clases de cada paso. Antes de eso no hay avance que mostrar. */
    isSet,
    progress: rank && isSet ? beltProgress(rank, classes, settings, yearAge(athlete.birth_date, today)) : null,
    graduations: readGraduations(meta),
    /** Clases por semana, en promedio de las últimas ocho. */
    perWeek: (recent.count ?? 0) / RHYTHM_WEEKS,
  }
}

export type BeltStatus = Awaited<ReturnType<typeof loadBeltStatus>>

/** El cinturón y el avance de quien tiene la sesión abierta, para su portal. `null` si no tiene ficha. */
export async function getMyBeltStatus(): Promise<BeltStatus | null> {
  const athleteId = await resolveCurrentAthleteIdInClub()
  if (!athleteId) return null
  const [clubId, timeZone, progression] = await Promise.all([getClubId(), getClubTimeZone(), getClubProgression()])
  return loadBeltStatus(athleteId, { clubId, timeZone, ...progression })
}

/** «Te faltan 12 clases para tu tercer grado», para quien acaba de marcar su asistencia en ese club. */
export async function getProgressNote(clubId: string, athleteId: string): Promise<string | null> {
  const { data: club } = await createAdminClient().from('clubs').select('sport_type, timezone, settings').eq('id', clubId).single()
  if (!isBjj(club?.sport_type)) return null
  const saved = (club?.settings as Record<string, unknown> | null)?.belt_progression
  if (!saved) return null
  const { progress } = await loadBeltStatus(athleteId, {
    clubId, timeZone: club?.timezone ?? 'America/Santiago', settings: readBeltProgression(saved), isSet: true,
  })
  return progress && progressHeadline(progress)
}
