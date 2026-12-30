import { auth } from '@clerk/nextjs/server'
import { getClubMembershipRole } from '@/lib/actions/club-context'
import { createAdminClient } from '@/lib/supabase/admin'

export async function getPostAuthRedirectPath() {
  const { userId } = await auth()
  if (!userId) return '/sign-in'

  const supabase = createAdminClient()

  const { data: superAdmin } = await supabase
    .from('super_admins')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (superAdmin) return '/super-admin'

  // El rol en el club que tiene abierto, no en el último al que entró: hay quien administra uno y entrena en otro.
  const role = await getClubMembershipRole().catch(() => null)
  if (!role) return '/onboarding'
  return role === 'athlete' ? '/dashboard/athlete' : '/dashboard'
}
