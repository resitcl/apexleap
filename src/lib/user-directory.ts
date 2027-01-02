import { getAccounts } from '@/lib/auth/accounts'

export type UserInfo = { name: string | null; email: string | null }

/** Nombre y correo de varias cuentas. Lo que no se pueda averiguar queda en `null`. */
export async function getUsersInfo(ids: string[]): Promise<Record<string, UserInfo>> {
  const info: Record<string, UserInfo> = Object.fromEntries(ids.map((id) => [id, { name: null, email: null }]))
  if (ids.length === 0) return info
  try {
    for (const { id, name, email } of await getAccounts(ids)) info[id] = { name: name ?? email, email }
  } catch (err) {
    // El nombre no es motivo para que falle la pantalla: se muestra lo que hay.
    console.error('[cuentas] no se pudieron leer:', err)
  }
  return info
}
