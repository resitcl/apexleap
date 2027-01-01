import { auth } from '@clerk/nextjs/server'
import { getClubMembershipRole } from '@/lib/actions/club-context'
import { createAdminClient } from '@/lib/supabase/admin'

export async function getPostAuthRedirectPath() {
  const { userId } = await auth()
  if (!userId) return '/sign-in'

  const [{ data: superAdmin }, role] = await Promise.all([
    createAdminClient().from('super_admins').select('id').eq('user_id', userId).maybeSingle(),
    // El rol en el club que tiene abierto, no en el último al que entró: hay quien administra uno y entrena en otro.
    getClubMembershipRole().catch(() => null),
  ])

  if (superAdmin) return '/super-admin'
  if (!role) return '/onboarding'
  return role === 'athlete' ? '/dashboard/athlete' : '/dashboard'
}
