import { getClubId } from '@/lib/actions/club-context'
import { createAdminClient } from '@/lib/supabase/admin'

type Athlete = { id: string; name: string; technical_meta: Record<string, unknown> | null }

/** La ficha como queda, o por qué no se puede cambiar. */
export type MetaChange = { meta: Record<string, unknown> } | { error: string }

const ATTEMPTS = 4

/**
 * Cambia la ficha deportiva de alguien del club a partir de lo que tiene guardado.
 *
 * Todo eso vive en una sola columna: el cinturón, las graduaciones, los campeonatos. Si dos personas la cambian a
 * la vez (el profesor gradúa mientras el alumno marca «Voy»), la segunda vuelve a leerla: así nadie borra lo del otro.
 */
export async function changeAthleteMeta(id: string, change: (athlete: Athlete) => MetaChange | Promise<MetaChange>): Promise<{ error?: string }> {
  const clubId = await getClubId()
  const athletes = () => createAdminClient().from('athletes')

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { data: athlete, error } = await athletes()
      .select('id, name, technical_meta, updated_at').eq('id', id).eq('club_id', clubId).maybeSingle()
    if (error) throw new Error(error.message)
    if (!athlete) return { error: 'No encontramos esa ficha. Recarga la página.' }

    const result = await change(athlete)
    if ('error' in result) return result

    const saved = await athletes()
      .update({ technical_meta: result.meta })
      .eq('id', id).eq('club_id', clubId)
      // La base renueva esta fecha en cada cambio: si ya no es la misma, alguien la cambió después de leerla.
      .eq('updated_at', athlete.updated_at)
      .select('id')
    if (saved.error) throw new Error(saved.error.message)
    if (saved.data.length > 0) return {}
  }
  return { error: 'Otra persona está cambiando esa ficha. Vuelve a intentarlo.' }
}
