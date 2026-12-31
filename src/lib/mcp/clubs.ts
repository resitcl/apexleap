import { createAdminClient } from '@/lib/supabase/admin'
import { DEFAULT_TIME_ZONE, todayYmd } from '@/lib/billing-utils'
import { one } from '@/lib/supabase/one'

/** Algo que la persona puede corregir. Su texto se muestra tal cual; el de cualquier otro error, no. */
export class McpUserError extends Error {}

export interface McpClub {
  id: string
  name: string
  timeZone: string
  /** Hoy en hora de la academia (YYYY-MM-DD). */
  today: string
}

/**
 * Las academias que esta persona administra. Es la única puerta de la conexión con Claude: la base no filtra por
 * academia, así que toda lectura y todo cambio parte de un club que salió de aquí. Los profesores no entran, aunque
 * tengan permiso de cobros en el panel.
 */
export async function getAdminClubs(userId: string): Promise<McpClub[]> {
  const { data, error } = await createAdminClient()
    .from('user_clubs')
    .select('club_id, clubs(name, timezone)')
    .eq('user_id', userId)
    .eq('is_active', true)
    .in('role', ['admin', 'admin_athlete'])
    .order('created_at')
  if (error) throw new Error(error.message)

  return data.map((row) => {
    const club = one<{ name: string; timezone: string | null }>(row.clubs)
    const timeZone = club?.timezone?.trim() || DEFAULT_TIME_ZONE
    return { id: row.club_id as string, name: club?.name?.trim() || 'Academia', timeZone, today: todayYmd(timeZone) }
  })
}

/** Se pide por id y no por nombre: hay quien administra dos academias que se llaman casi igual. */
export async function getAdminClub(userId: string, clubId: string): Promise<McpClub> {
  const club = (await getAdminClubs(userId)).find(({ id }) => id === clubId.toLowerCase())
  if (!club) throw new McpUserError('No administras una academia con ese id. Pide la lista con «mis_academias».')
  return club
}
