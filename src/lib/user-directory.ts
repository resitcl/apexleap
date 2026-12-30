import { clerkClient } from '@clerk/nextjs/server'
import { createAdminClient } from '@/lib/supabase/admin'

export type UserInfo = { name: string | null; email: string | null }

/** Clerk acepta hasta 100 cuentas por consulta. */
const CLERK_MAX = 100

/**
 * Nombre y correo de varias cuentas, por su id de Clerk. Salen de nuestra copia (`users`); si a alguna
 * le falta un dato ahí, se le pregunta a Clerk. Si Clerk no responde, ese dato queda en `null`.
 */
export async function getUsersInfo(ids: string[]): Promise<Record<string, UserInfo>> {
  if (ids.length === 0) return {}
  const info: Record<string, UserInfo> = Object.fromEntries(ids.map((id) => [id, { name: null, email: null }]))

  const { data } = await createAdminClient().from('users').select('clerk_id, name, email').in('clerk_id', ids)
  for (const u of data ?? []) info[u.clerk_id] = { name: u.name || null, email: u.email || null }

  const missing = ids.filter((id) => !info[id].name || !info[id].email).slice(0, CLERK_MAX)
  if (missing.length === 0) return info
  try {
    const clerk = await clerkClient()
    const accounts = await clerk.users.getUserList({ userId: missing, limit: missing.length })
    for (const account of accounts.data) {
      const known = info[account.id]
      const email = known?.email ?? account.emailAddresses?.[0]?.emailAddress ?? null
      const name = known?.name ?? ([account.firstName, account.lastName].filter(Boolean).join(' ') || email)
      info[account.id] = { name, email }
    }
  } catch {
    // Sin Clerk se muestra lo que hay: el nombre no es motivo para que falle la pantalla.
  }
  return info
}
