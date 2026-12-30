'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { assertClubStaff, getClubId, resolveCurrentAthleteIdInClub } from '@/lib/actions/club-context'
import { changeAthleteMeta } from '@/lib/athlete-meta'
import { isYmd } from '@/lib/belt-progression'
import { tournamentIdIn, type Tournament } from '@/lib/smoothcomp'
import { parseTournamentHistory, type TournamentHistoryEntry } from '@/lib/sport-fields'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTournaments } from '@/lib/tournaments'

/** Lo que no se puede guardar vuelve en `error`: el mensaje de un error lanzado no llega a la pantalla en producción. */
type Result = { error?: string }

const GONE = 'Ese campeonato ya no está en Smoothcomp. Recarga la página.'

const findTournament = async (id: number): Promise<Tournament | undefined> => (await getTournaments())?.find((t) => t.id === id)

const refresh = () => revalidatePath('/dashboard', 'layout')

/** Cambia los campeonatos anotados en la ficha de quien tiene la sesión abierta. */
async function updateMine(change: (entries: TournamentHistoryEntry[]) => TournamentHistoryEntry[]): Promise<Result> {
  const athleteId = await resolveCurrentAthleteIdInClub()
  if (!athleteId) return { error: 'No encontramos tu ficha.' }
  const result = await changeAthleteMeta(athleteId, ({ technical_meta }) => ({
    meta: { ...technical_meta, tournament_history: change(parseTournamentHistory(technical_meta)) },
  }))
  refresh()
  return result
}

/** El alumno avisa que va a un campeonato, o que ya no. La inscripción se hace en Smoothcomp. */
export async function setGoing(tournamentId: number, going: boolean): Promise<Result> {
  const isThis = (entry: TournamentHistoryEntry) => tournamentIdIn(entry.url) === tournamentId
  // Con resultados ya cargados es parte de su historial: se borra solo desde ahí.
  if (!going) return updateMine((entries) => entries.filter((entry) => !isThis(entry) || !!entry.results?.length))

  const tournament = await findTournament(tournamentId)
  if (!tournament) return { error: GONE }
  const { name, start, url } = tournament
  return updateMine((entries) =>
    entries.some(isThis) ? entries : [...entries, { id: randomUUID(), federation: '', event_name: name, date: start, url }])
}

/** La academia va a un campeonato: queda en el calendario, a la vista de los alumnos. O deja de ir. */
export async function setClubGoing(tournamentId: number, going: boolean): Promise<Result> {
  await assertClubStaff()
  const tournament = await findTournament(tournamentId)
  if (!tournament) return { error: GONE }
  const clubId = await getClubId()
  const { name, start, end, city, url } = tournament

  const events = () => createAdminClient().from('club_events')
  // Se quita siempre, también al agregarlo: si dos personas del equipo lo marcan a la vez, queda una sola vez.
  const removed = await events().delete().eq('club_id', clubId).eq('description', url)
  if (removed.error) throw new Error(removed.error.message)
  if (going) {
    const { error } = await events().insert({
      club_id: clubId,
      name,
      event_type: 'tournament',
      event_date: start,
      end_date: end > start ? end : null,
      location: city || null,
      description: url,
      is_visible_to_athletes: true,
    })
    if (error) throw new Error(error.message)
  }
  refresh()
  return {}
}

/** Agrega un campeonato a la propia ficha, o guarda los cambios de uno que ya estaba. */
export async function saveMyTournament(input: TournamentHistoryEntry): Promise<Result> {
  // Pasa por la misma lectura que lo guardado: así entra solo lo que se conoce.
  const [entry] = parseTournamentHistory({ tournament_history: [input] })
  if (!entry?.event_name.trim()) return { error: 'Escribe el nombre del campeonato.' }
  if (!isYmd(entry.date)) return { error: 'Elige la fecha del campeonato.' }
  return updateMine((entries) =>
    entries.some((e) => e.id === entry.id) ? entries.map((e) => (e.id === entry.id ? entry : e)) : [...entries, entry])
}

export async function removeMyTournament(id: string): Promise<Result> {
  return updateMine((entries) => entries.filter((entry) => entry.id !== id))
}
