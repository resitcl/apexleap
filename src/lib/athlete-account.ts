import { deleteAccount, findAccountByEmail, getAccounts } from '@/lib/auth/accounts'
import { emailFilter } from '@/lib/email-match'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Borra la cuenta de quien se dio de baja, para que quede solo la gente de la plataforma. No se puede
 * deshacer: si vuelve, se registra de nuevo y su ficha se reconoce por el correo.
 *
 * La cuenta se busca por la ficha o por su correo verificado. Se conserva si sirve para algo más: es del equipo o de
 * otro club, administra la plataforma, o entra a ver otra ficha vigente, como la de un hijo. Ante un error, también.
 *
 * @returns `false` si había que borrarla y no se pudo.
 */
export async function closeAthleteAccount(
  clubId: string,
  { user_id: userId, email }: { user_id: string | null; email: string | null },
): Promise<boolean> {
  const address = email?.trim()
  try {
    const [linked, sameAddress] = await Promise.all([
      userId ? getAccounts([userId]) : [],
      address ? findAccountByEmail(address) : null,
    ])
    const accounts = new Map([...linked, ...(sameAddress ? [sameAddress] : [])].map((account) => [account.id, account]))

    for (const account of accounts.values()) {
      if (account.id !== userId && !account.verified) continue
      if (await isStillNeeded(account.id, account.verified ? account.email : null, clubId)) continue

      await deleteAccount(account.id)
      await forgetAccount(account.id)
    }
    return true
  } catch (err) {
    console.error('[cuenta] no se pudo borrar la de quien se dio de baja:', err)
    return false
  }
}

async function isStillNeeded(accountId: string, email: string | null, clubId: string): Promise<boolean> {
  const supabase = createAdminClient()
  const [memberships, platform, records] = await Promise.all([
    supabase.from('user_clubs').select('club_id, role').eq('user_id', accountId).eq('is_active', true),
    supabase.from('super_admins').select('user_id').eq('user_id', accountId),
    supabase
      .from('athletes')
      .select('id')
      .is('archived_at', null)
      .or([`user_id.eq.${accountId}`, ...(email ? [emailFilter(email)] : [])].join(','))
      .limit(1),
  ])
  const failed = memberships.error ?? platform.error ?? records.error
  if (failed) throw new Error(failed.message)

  // Sin acceso a este club no se sabe de quién es: no se toca.
  const isOnlyAthleteHere = memberships.data!.length > 0
    && memberships.data!.every((m) => m.club_id === clubId && m.role === 'athlete')
  return !isOnlyAthleteHere || platform.data!.length > 0 || records.data!.length > 0
}

/** Su ficha queda libre para la cuenta nueva que tenga su correo. */
async function forgetAccount(accountId: string) {
  const supabase = createAdminClient()
  const done = await Promise.all([
    supabase.from('user_clubs').update({ is_active: false }).eq('user_id', accountId),
    supabase.from('athletes').update({ user_id: null }).eq('user_id', accountId),
  ])
  for (const { error } of done) if (error) console.error('[cuenta] quedó un rastro de la cuenta borrada:', error.message)
}
