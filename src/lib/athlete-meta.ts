import { getClubId } from '@/lib/actions/club-context'
import { isBjj, keepRank } from '@/lib/belt-progression'
import { createAdminClient } from '@/lib/supabase/admin'

type Meta = Record<string, unknown>
type Athlete = { id: string; name: string; notes: string | null; technical_meta: Meta | null }

/** La ficha como queda, con las otras columnas que se guardan junto con ella; o por qué no se puede cambiar. */
export type MetaChange = { meta: Meta; columns?: Record<string, unknown> } | { error: string }

const ATTEMPTS = 4

/**
 * Cambia la ficha deportiva de alguien del club a partir de lo que tiene guardado.
 *
 * Todo eso vive en una sola columna: el cinturón, las graduaciones, los campeonatos. Si dos personas la cambian a
 * la vez (el profesor gradúa mientras el alumno marca «Voy»), la segunda vuelve a leerla: así nadie borra lo del otro.
 *
 * `clubId` se indica solo donde no hay una sesión de la que tomarlo.
 */
export async function changeAthleteMeta(
  id: string,
  change: (athlete: Athlete) => MetaChange | Promise<MetaChange>,
  clubId?: string,
): Promise<{ error?: string }> {
  const club = clubId ?? await getClubId()
  const athletes = () => createAdminClient().from('athletes')

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { data: athlete, error } = await athletes()
      .select('id, name, notes, technical_meta, updated_at').eq('id', id).eq('club_id', club).maybeSingle()
    if (error) throw new Error(error.message)
    if (!athlete) return { error: 'No encontramos esa ficha. Recarga la página.' }

    const result = await change(athlete)
    if ('error' in result) return result

    const saved = await athletes()
      .update({ ...result.columns, technical_meta: result.meta })
      .eq('id', id).eq('club_id', club)
      // La base renueva esta fecha en cada cambio: si ya no es la misma, alguien la cambió después de leerla.
      .eq('updated_at', athlete.updated_at)
      .select('id')
    if (saved.error) throw new Error(saved.error.message)
    if (saved.data.length > 0) return {}
  }
  return { error: 'Otra persona está cambiando esa ficha. Vuelve a intentarlo.' }
}

/**
 * Lo que llega del formulario de una ficha, con lo que se cambia en otra parte tal como está guardado: los
 * campeonatos y, en jiu-jitsu, el cinturón y sus graduaciones.
 */
export function sheetFromForm(saved: Meta | null, incoming: Meta | undefined, sport: string | null): Meta {
  const sheet = { ...incoming }
  delete sheet.tournament_history
  if (saved?.tournament_history) sheet.tournament_history = saved.tournament_history
  return isBjj(sport) ? keepRank(saved, sheet) : sheet
}
