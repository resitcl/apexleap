'use server'

import { createHash, randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { assertClubStaff, getClubId, resolveCurrentAthleteIdInClub } from '@/lib/actions/club-context'
import { changeAthleteMeta } from '@/lib/athlete-meta'
import { tournamentIdIn, type Tournament } from '@/lib/smoothcomp'
import { parseTournamentHistory, type TournamentHistoryEntry } from '@/lib/sport-fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { datesOf, getTournaments } from '@/lib/tournaments'

/** Lo que no se puede guardar vuelve en `error`: el mensaje de un error lanzado no llega a la pantalla en producción. */
type Result = { error?: string }

const GONE = 'Ese campeonato ya no está en Smoothcomp. Recarga la página.'

const findTournament = async (id: number): Promise<Tournament | undefined> => (await getTournaments())?.find((t) => t.id === id)

const refresh = () => revalidatePath('/dashboard', 'layout')

/** Cambia los campeonatos anotados en la ficha de quien tiene la sesión abierta. Con `athleteId`, el equipo cambia los de ese alumno. */
async function updateEntries(change: (entries: TournamentHistoryEntry[]) => TournamentHistoryEntry[], athleteId?: string): Promise<Result> {
  if (athleteId) await assertClubStaff()
  const id = athleteId || await resolveCurrentAthleteIdInClub()
  if (!id) return { error: 'No encontramos tu ficha.' }
  const result = await changeAthleteMeta(id, ({ technical_meta }) => ({
    meta: { ...technical_meta, tournament_history: change(parseTournamentHistory(technical_meta)) },
  }))
  refresh()
  return result
}

/** El alumno avisa que va a un campeonato, o que ya no. La inscripción se hace en Smoothcomp. */
export async function setGoing(tournamentId: number, going: boolean): Promise<Result> {
  const isThis = (entry: TournamentHistoryEntry) => tournamentIdIn(entry.url) === tournamentId
  // Con resultados ya cargados es parte de su historial: se borra solo desde ahí.
  if (!going) return updateEntries((entries) => entries.filter((entry) => !isThis(entry) || !!entry.results?.length))

  const tournament = await findTournament(tournamentId)
  if (!tournament) return { error: GONE }
  const { name, url } = tournament
  return updateEntries((entries) =>
    entries.some(isThis) ? entries : [...entries, { id: randomUUID(), federation: '', event_name: name, url, ...datesOf(tournament) }])
}

/** La academia va a un campeonato: queda en el calendario, a la vista de los alumnos. O deja de ir. */
export async function setClubGoing(tournamentId: number, going: boolean): Promise<Result> {
  await assertClubStaff()
  const clubId = await getClubId()
  // Sale de la academia y el campeonato: si dos personas del equipo lo marcan a la vez, queda una sola vez.
  const id = createHash('md5').update(`${clubId}/${tournamentId}`).digest('hex')
  const events = () => createAdminClient().from('club_events')

  if (going) {
    const tournament = await findTournament(tournamentId)
    if (!tournament) return { error: GONE }
    const { date, end_date = null } = datesOf(tournament)
    const { error } = await events().upsert({
      id,
      club_id: clubId,
      name: tournament.name,
      event_type: 'tournament',
      event_date: date,
      end_date,
      location: tournament.city || null,
      description: tournament.url,
      is_visible_to_athletes: true,
    }, { onConflict: 'id' })
    if (error) throw new Error(error.message)
  } else {
    const { error } = await events().delete().eq('id', id).eq('club_id', clubId)
    if (error) throw new Error(error.message)
  }
  refresh()
  return {}
}

/** Agrega un campeonato a la ficha, o guarda los cambios de uno que ya estaba. */
export async function saveTournament(input: TournamentHistoryEntry, athleteId?: string): Promise<Result> {
  // Pasa por la misma lectura que lo guardado: así entra solo lo que se conoce.
  const [entry] = parseTournamentHistory({ tournament_history: [input] })
  if (!entry?.event_name.trim()) return { error: 'Escribe el nombre del campeonato.' }
  if (!entry.date) return { error: 'Elige la fecha del campeonato.' }
  return updateEntries((entries) =>
    entries.some((e) => e.id === entry.id) ? entries.map((e) => (e.id === entry.id ? entry : e)) : [...entries, entry], athleteId)
}

export async function removeTournament(id: string, athleteId?: string): Promise<Result> {
  return updateEntries((entries) => entries.filter((entry) => entry.id !== id), athleteId)
}
