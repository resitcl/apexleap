import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Account } from './accounts'

export const MIN_PASSWORD = 8

const WAIT_MS = 60_000
/** Cuentas nuevas sin confirmar que se aceptan en una hora, entre todas las academias. */
const NEW_PER_HOUR = 60

/**
 * Los códigos salen desde nuestro correo, así que el límite es nuestro: uno por minuto a cada persona y, para quien
 * escriba correos ajenos en serie, un tope por hora de cuentas nuevas que nadie confirmó.
 */
export async function codesTooOften(account: Account | null): Promise<'just-sent' | 'too-many' | null> {
  if (account) return Date.now() - account.codeSentAt < WAIT_MS ? 'just-sent' : null

  // Las más nuevas vienen primero.
  const { data, error } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: NEW_PER_HOUR })
  if (error) throw error
  const since = Date.now() - 60 * 60_000
  const waiting = data.users.filter((user: User) => !user.email_confirmed_at && Date.parse(user.created_at) > since)
  return waiting.length >= NEW_PER_HOUR ? 'too-many' : null
}
