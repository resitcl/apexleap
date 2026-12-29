'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { assertClubStaff, getClubId } from '@/lib/actions/club-context'
import { digitsOf, plain } from '@/lib/search-text'

export type AthleteHit = { id: string; name: string; email: string | null }

const MAX_HITS = 6

/**
 * Busca alumnos del club por nombre, correo o RUT, sin que importen tildes, mayúsculas, puntos ni guion.
 *
 * La base no compara sin tildes, así que recibe un patrón amplio (`_` calza con cualquier letra donde
 * podría haber una tilde) y la comparación exacta se hace aquí. Ese patrón solo lleva letras, números y
 * comodines: lo que se escribe en el buscador nunca llega crudo al filtro.
 */
export async function searchAthletes(query: string): Promise<AthleteHit[]> {
  await assertClubStaff()

  const words = plain(query).slice(0, 60).split(/[^a-z0-9@.+-]+/).filter(Boolean)
  const digits = digitsOf(query).slice(0, 12)
  if (words.join('').length < 2) return []

  const pattern = words.map((w) => w.replace(/[^a-z0-9]|[aeioun]/g, '_')).join('*')
  const filters = [`name.ilike.*${pattern}*`, `email.ilike.*${pattern}*`]
  if (digits.length >= 3) filters.push(`document_number.ilike.*${digits.split('').join('*')}*`)

  const clubId = await getClubId()
  const { data, error } = await createAdminClient()
    .from('athletes')
    .select('id, name, email, document_number')
    .eq('club_id', clubId)
    .is('archived_at', null)
    .or(filters.join(','))
    .order('name')
    .limit(1000)
  if (error) throw new Error('No se pudo buscar')

  return (data ?? [])
    .filter((a) => {
      const text = `${plain(a.name)} ${plain(a.email)}`
      return words.every((w) => text.includes(w)) || (digits.length >= 3 && digitsOf(a.document_number).includes(digits))
    })
    .slice(0, MAX_HITS)
    .map((a) => ({ id: a.id as string, name: a.name as string, email: (a.email as string | null) ?? null }))
}
