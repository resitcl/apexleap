import { unstable_cache } from 'next/cache'
import { getClubId, resolveCurrentAthleteIdInClub } from '@/lib/actions/club-context'
import { dedupeAthletes } from '@/lib/athlete-rules'
import { readRank, type Rank } from '@/lib/belt-progression'
import { plain } from '@/lib/search-text'
import { parseTournaments, SMOOTHCOMP_URL, tournamentIdIn, type Tournament } from '@/lib/smoothcomp'
import { parseTournamentHistory, type TournamentHistoryEntry } from '@/lib/sport-fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

type Meta = Record<string, unknown> | null

// ─── Smoothcomp ──────────────────────────────────────────────────────────────

/** Su robots.txt permite esta página con diez segundos entre visitas. Aquí se lee una vez al día. */
const readSmoothcomp = unstable_cache(async () => {
  const res = await fetch(SMOOTHCOMP_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; tournament-calendar/1.0)', Accept: 'text/html' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Smoothcomp respondió ${res.status}`)
  return parseTournaments(await res.text())
}, ['smoothcomp-tournaments'], { revalidate: 86_400 })

const RETRY_MS = 10 * 60_000
let failedAt = 0

/** Todos los que vienen, o `null` si no se pudieron leer. */
export async function getTournaments(): Promise<Tournament[] | null> {
  // Una falla no se guarda, pero se espera un rato: así no se le insiste a Smoothcomp en cada visita.
  if (Date.now() - failedAt < RETRY_MS) return null
  try {
    return await readSmoothcomp()
  } catch (err) {
    failedAt = Date.now()
    console.error('[campeonatos] no se pudo leer Smoothcomp:', err)
    return null
  }
}

/** Por orden alfabético de su nombre. Desde uno de ellos se viaja a competir a los demás. */
const SOUTH_AMERICA = ['AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'PY', 'PE', 'UY', 'VE']

const regionNames = new Intl.DisplayNames('es', { type: 'region' })
export const countryName = (code: string) => regionNames.of(code) ?? code

export type TournamentList = {
  /** Los que vienen en todos los países, por fecha. */
  tournaments: Tournament[]
  /** El país del club. */
  home: string
  /** Para elegir: el del club y los vecinos que tengan alguno. */
  countries: { code: string; count: number }[]
}

/** Los campeonatos que vienen, o `null` si no se pudieron leer. */
export async function getTournamentList(today: string): Promise<TournamentList | null> {
  const [all, club] = await Promise.all([
    getTournaments(),
    createAdminClient().from('clubs').select('country').eq('id', await getClubId()).single(),
  ])
  if (!all) return null

  const tournaments = all.filter((t) => t.start >= today)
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
export async function getClubPicks(today: string): Promise<Set<number>> {
  const { data, error } = await createAdminClient()
    .from('club_events').select('description').eq('club_id', await getClubId()).gte('event_date', today)
  if (error) throw new Error(error.message)
  return new Set(data.map((e) => tournamentIdIn(e.description)).filter((id) => id !== null))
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
