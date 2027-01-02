import type { Session } from '@/lib/auth'
import { syncAthleteWithRole } from '@/lib/admin-athlete-sync'
import { createAdminClient } from '@/lib/supabase/admin'

export type Invitation = { id: string; club_id: string; role: string }

/**
 * Cumple la invitación que alguien recibió en su correo: queda en el club con ese rol. Sirve igual para una cuenta nueva
 * o una que ya existía.
 *
 * @param currentRole el que ya tiene en ese club, si está vigente.
 * @returns el rol con que queda.
 */
export async function acceptInvitation({ userId }: Session, invitation: Invitation, currentRole: string | null): Promise<string> {
  const supabase = createAdminClient()
  const { id, club_id: clubId } = invitation
  // Una invitación de alumno no le quita su rol a quien ya es del equipo.
  const role = invitation.role === 'athlete' && currentRole ? currentRole : invitation.role

  const { error } = await supabase
    .from('user_clubs')
    .upsert({ user_id: userId, club_id: clubId, role, is_active: true }, { onConflict: 'user_id,club_id' })
  if (error) throw new Error(error.message)
  await supabase.from('club_invitations').update({ status: 'accepted', accepted_at: new Date().toISOString() }).eq('id', id)

  // Quien entrena y es del equipo necesita su ficha; quien queda solo en el equipo, no.
  if (role !== currentRole && role !== 'athlete') {
    await syncAthleteWithRole({ clubId, userId, previousRole: currentRole, role })
      .catch((err) => console.error('[invitación] no se pudo poner al día la ficha:', err))
  }
  return role
}
