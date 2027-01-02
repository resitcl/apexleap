import { getClubMembershipRole } from '@/lib/actions/club-context'
import { getSession, type Session } from '@/lib/auth'
import { acceptInvitation, type Invitation } from '@/lib/invitations'
import { createAdminClient } from '@/lib/supabase/admin'

export async function getPostAuthRedirectPath() {
  const session = await getSession()
  if (!session) return '/sign-in'

  const supabase = createAdminClient()
  const [{ data: superAdmin }, { data: invitations }, role] = await Promise.all([
    supabase.from('super_admins').select('id').eq('user_id', session.userId).maybeSingle(),
    session.email
      ? supabase.from('club_invitations').select('id, club_id, role').eq('email', session.email).eq('status', 'pending')
      : { data: null },
    // El rol en el club que tiene abierto, no en el último al que entró: hay quien administra uno y entrena en otro.
    getClubMembershipRole().catch(() => null),
  ])

  const invitedAs = invitations?.length ? await acceptAll(session, invitations) : null
  if (superAdmin) return '/super-admin'
  const current = role ?? invitedAs
  if (!current) return '/onboarding'
  return current === 'athlete' ? '/dashboard/athlete' : '/dashboard'
}

/** El rol con que quedó en el primero de los clubes que la invitaron. */
async function acceptAll(session: Session, invitations: Invitation[]): Promise<string | null> {
  const { data: memberships } = await createAdminClient()
    .from('user_clubs')
    .select('club_id, role')
    .eq('user_id', session.userId)
    .eq('is_active', true)
  const roles = await Promise.all(invitations.map((invitation) =>
    acceptInvitation(session, invitation, memberships?.find((m) => m.club_id === invitation.club_id)?.role ?? null)
      .catch((err) => { console.error('[invitación] no se pudo aceptar:', err); return null })))
  return roles.find((role) => role) ?? null
}
