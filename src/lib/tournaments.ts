import { unstable_cache } from 'next/cache'
import { getClubId, resolveCurrentAthleteIdInClub } from '@/lib/actions/club-context'
import { changeAthleteMeta } from '@/lib/athlete-meta'
import { dedupeAthletes } from '@/lib/athlete-rules'
import { readRank, type Rank } from '@/lib/belt-progression'
import { plain } from '@/lib/search-text'
import { parseTournaments, SMOOTHCOMP_URL, tournamentIdIn, type Tournament } from '@/lib/smoothcomp'
import { parseTournamentHistory, type TournamentHistoryEntry } from '@/lib/sport-fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

type Meta = Record<string, unknown> | null

// ─── Smoothcomp ──────────────────────────────────────────────────────────────

const RETRY_MS = 10 * 60_000
let failedAt = 0

/** Su robots.txt permite esta página con diez segundos entre visitas. Aquí se lee una vez al día. */
const readSmoothcomp = unstable_cache(async () => {
  // Una falla no se guarda, pero se espera un rato: así no se le insiste en cada visita.
  if (Date.now() - failedAt < RETRY_MS) throw new Error('Smoothcomp falló hace poco')
  let tournaments: Tournament[]
  try {
    const res = await fetch(SMOOTHCOMP_URL, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; tournament-calendar/1.0)', Accept: 'text/html' },
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`Smoothcomp respondió ${res.status}`)
    tournaments = parseTournaments(await res.text())
  } catch (err) {
    failedAt = Date.now()
    console.error('[campeonatos] no se pudo leer Smoothcomp:', err)
    throw err
  }
  await updateSavedDates(tournaments).catch((err) => console.error('[campeonatos] no se pudieron poner al día las fechas:', err))
  return tournaments
}, ['smoothcomp-tournaments'], { revalidate: 86_400 })

/** Los de todo el mundo: los que vienen y los que ya empezaron. `null` si no se pudieron leer. */
export const getTournaments = (): Promise<Tournament[] | null> => readSmoothcomp().catch(() => null)

/** El primer y el último día, como se guardan: el último, solo si dura más de uno. */
export const datesOf = ({ start, end }: Tournament) => ({ date: start, end_date: end > start ? end : undefined })

/**
 * Un campeonato puede cambiar de fecha después de que alguien lo marcó. Se corrige donde quedó anotada, en todas las
 * academias: en su calendario y en las fichas de los alumnos.
 */
async function updateSavedDates(tournaments: Tournament[]) {
  const supabase = createAdminClient()
  const byId = new Map(tournaments.map((t) => [t.id, datesOf(t)]))
  /** Las fechas que muestra hoy Smoothcomp, si no son las guardadas. */
  const moved = (link: unknown, date: string | undefined, endDate: string | null | undefined) => {
    const dates = byId.get(tournamentIdIn(link) ?? 0)
    return dates && (dates.date !== date || dates.end_date !== (endDate ?? undefined)) ? dates : null
  }

  const [events, athletes] = await Promise.all([
    fetchAllRows((from, to) => supabase
      .from('club_events').select('id, description, event_date, end_date', { count: 'exact' })
      .eq('event_type', 'tournament').order('id').range(from, to)),
    fetchAllRows((from, to) => supabase
      .from('athletes').select('id, club_id, technical_meta', { count: 'exact' })
      .like('technical_meta->>tournament_history', '%smoothcomp.com/%').order('id').range(from, to)),
  ])

  for (const event of events) {
    const dates = moved(event.description, event.event_date, event.end_date)
    if (!dates) continue
    const { error } = await supabase
      .from('club_events').update({ event_date: dates.date, end_date: dates.end_date ?? null }).eq('id', event.id)
    if (error) throw new Error(error.message)
  }
  for (const { id, club_id, technical_meta } of athletes) {
    if (!parseTournamentHistory(technical_meta).some((entry) => moved(entry.url, entry.date, entry.end_date))) continue
    await changeAthleteMeta(id, ({ technical_meta: meta }) => ({
      meta: {
        ...meta,
        tournament_history: parseTournamentHistory(meta).map((entry) => ({ ...entry, ...moved(entry.url, entry.date, entry.end_date) })),
      },
    }), club_id)
  }
}

/** Por orden alfabético de su nombre. Desde uno de ellos se viaja a competir a los demás. */
const SOUTH_AMERICA = ['AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'PY', 'PE', 'UY', 'VE']

const regionNames = new Intl.DisplayNames('es', { type: 'region' })
export const countryName = (code: string) => regionNames.of(code) ?? code

export type TournamentList = {
  /** Los que no han terminado en todos los países, por fecha. */
  tournaments: Tournament[]
  /** El país del club. */
  home: string
  /** Para elegir: el del club y los vecinos que tengan alguno. */
  countries: { code: string; count: number }[]
}

/** Los campeonatos que vienen o están en curso, o `null` si no se pudieron leer. */
export async function getTournamentList(today: string): Promise<TournamentList | null> {
  const [all, club] = await Promise.all([
    getTournaments(),
    createAdminClient().from('clubs').select('country').eq('id', await getClubId()).single(),
  ])
  if (!all) return null

  const tournaments = all.filter((t) => t.end >= today)
  // En la ficha del club, el país es texto libre: «Chile», «México».
  const written = plain(club.data?.country).trim()
  const home = [...new Set([...SOUTH_AMERICA, ...all.map((t) => t.country)])].find((code) => plain(countryName(code)) === written) ?? 'CL'
  const countries = [home, ...(SOUTH_AMERICA.includes(home) ? SOUTH_AMERICA.filter((code) => code !== home) : [])]
    .map((code) => ({ code, count: tournaments.filter((t) => t.country === code).length }))
    .filter(({ code, count }) => code === home || count > 0)
  return { tournaments, home, countries }
}

// ─── La academia ─────────────────────────────────────────────────────────────

/** A cuáles va la academia: los que el equipo puso en su calendario, con el enlace de Smoothcomp. */
export async function getClubPicks(): Promise<Set<number>> {
  const clubId = await getClubId()
  const events = await fetchAllRows((from, to) => createAdminClient()
    .from('club_events').select('description', { count: 'exact' })
    .eq('club_id', clubId).eq('event_type', 'tournament').order('id').range(from, to))
  return new Set(events.map((e) => tournamentIdIn(e.description)).filter((id) => id !== null))
}

export type Competitor = { id: string; name: string; rank: Rank | null; weightClass: string | null }

/** Los campeonatos que tiene anotados cada alumno activo: los que vienen y los que ya pasaron. */
export async function getClubEntries(): Promise<{ athlete: Competitor; entry: TournamentHistoryEntry }[]> {
  const clubId = await getClubId()
  const rows = await fetchAllRows((from, to) =>
    createAdminClient()
      .from('athletes')
      .select('id, user_id, email, name, technical_meta', { count: 'exact' })
      .eq('club_id', clubId)
      .eq('status', 'active')
      .is('archived_at', null)
      .order('id')
      .range(from, to),
  )
  return dedupeAthletes(rows).flatMap((row) => {
    const meta = row.technical_meta as Meta
    const athlete = { id: row.id, name: row.name, rank: readRank(meta), weightClass: (meta?.weight_class as string | undefined) ?? null }
    return parseTournamentHistory(meta).map((entry) => ({ athlete, entry }))
  })
}

// ─── El alumno ───────────────────────────────────────────────────────────────

/** La ficha de quien tiene la sesión abierta, con los campeonatos que anotó. `null` si no tiene ficha. */
export async function getMyEntries() {
  const athleteId = await resolveCurrentAthleteIdInClub()
  if (!athleteId) return null
  const { data, error } = await createAdminClient()
    .from('athletes').select('birth_date, technical_meta').eq('id', athleteId).eq('club_id', await getClubId()).single()
  if (error) throw new Error(error.message)
  const meta = data.technical_meta as Meta
  return { athleteId, birthDate: data.birth_date as string | null, meta, entries: parseTournamentHistory(meta) }
}
