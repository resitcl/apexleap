import type { User } from '@supabase/supabase-js'
import { sameEmail } from '@/lib/email-match'
import { createAdminClient } from '@/lib/supabase/admin'
import { nameOf } from './profile'

/** Las cuentas de todos, para el servidor. */
export type Account = {
  id: string
  email: string | null
  /** Escribió el código que llegó a su correo, o entró con Google. */
  verified: boolean
  name: string | null
  /** Cuándo se le envió el último código. */
  codeSentAt: number
}

const toAccount = (user: User): Account => ({
  id: user.id,
  email: user.email?.trim().toLowerCase() || null,
  verified: !!user.email_confirmed_at,
  name: nameOf(user.user_metadata),
  codeSentAt: Math.max(0, ...[user.confirmation_sent_at, user.recovery_sent_at].map((at) => (at ? Date.parse(at) : 0))),
})

const PAGE = 1000
/** Hasta aquí sale mejor pedirlas de a una que traer la lista. */
const FEW = 5

export async function getAccounts(ids: string[]): Promise<Account[]> {
  const { admin } = createAdminClient().auth
  const wanted = new Set(ids)
  if (wanted.size <= FEW) {
    const found = await Promise.all([...wanted].map(async (id) => {
      const { data, error } = await admin.getUserById(id)
      if (error && error.code !== 'user_not_found' && error.code !== 'validation_failed') throw error
      return data.user ? [toAccount(data.user)] : []
    }))
    return found.flat()
  }
  const accounts: Account[] = []
  for (let page = 1; accounts.length < wanted.size; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: PAGE })
    if (error) throw error
    accounts.push(...data.users.filter((user) => wanted.has(user.id)).map(toAccount))
    if (data.users.length < PAGE) break
  }
  return accounts
}

/** La librería no permite buscar por correo, pero el servidor de cuentas sí. */
export async function findAccountByEmail(email: string): Promise<Account | null> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const query = new URLSearchParams({ filter: email.trim().toLowerCase(), per_page: '200' })
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`No se pudo buscar la cuenta (${response.status})`)
  const { users } = (await response.json()) as { users: User[] }
  // El filtro también trae los correos que contienen a este.
  const user = users.find((candidate) => sameEmail(candidate.email, email))
  return user ? toAccount(user) : null
}

export async function deleteAccount(id: string) {
  const { error } = await createAdminClient().auth.admin.deleteUser(id)
  if (error) throw error
}
