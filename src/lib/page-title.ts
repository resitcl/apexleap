import type { Metadata } from 'next'
import { getClubId, getClubMembershipRole, getClubVocab, isClubStaffRole } from '@/lib/actions/club-context'
import type { SportVocab } from '@/lib/sport-vocab'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Títulos de la pestaña del navegador que no son fijos. Los fijos van en la página:
 * `export const metadata = { title: 'Pagos' }`. El nombre del club lo agrega el layout del panel.
 */

/** Título con las palabras del deporte del club: «Jugadores» o «Alumnos». */
export async function vocabTitle(label: (vocab: SportVocab) => string): Promise<Metadata> {
  return { title: label(await getClubVocab()) }
}

/**
 * El nombre de lo que está abierto: una persona, una clase, un plan. Corre a la par de la página, antes de
 * que ella revise el acceso, así que aquí solo lo ve el equipo del club.
 */
export async function recordTitle(
  table: 'athletes' | 'schedules' | 'competitions' | 'plans',
  id: string,
  fallback: string,
): Promise<Metadata> {
  try {
    if (!isClubStaffRole(await getClubMembershipRole())) return { title: fallback }
    const { data } = await createAdminClient().from(table).select('name').eq('id', id).eq('club_id', await getClubId()).maybeSingle()
    return { title: data?.name || fallback }
  } catch {
    return { title: fallback }
  }
}
