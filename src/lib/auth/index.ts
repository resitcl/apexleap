import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { combineChunks, stringFromBase64URL } from '@supabase/ssr'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { clientIp, createAuthClient, SESSION_COOKIE } from './client'
import { nameOf, photoOf } from './profile'

/** La cuenta con que se entró. El correo siempre está verificado: sin eso, Supabase no abre la sesión. */
export type Session = { userId: string; email: string | null; name: string | null; photoUrl: string | null }

/** Lo que dice un permiso firmado por Supabase, o `null` si es falso o venció. */
export async function readToken(token: string) {
  const { auth } = createAuthClient({ getAll: () => [] })
  try {
    const { data, error } = await auth.getClaims(token)
    // Que Supabase no responda no significa que la sesión sea mala.
    if (error && isAuthRetryableFetchError(error)) throw error
    return data?.claims ?? null
  } catch (err) {
    if (isAuthRetryableFetchError(err)) throw err
    return null
  }
}

async function accessToken(): Promise<string | null> {
  const store = await cookies()
  const value = await combineChunks(SESSION_COOKIE, (name) => store.get(name)?.value)
  if (!value?.startsWith('base64-')) return null
  try {
    return JSON.parse(stringFromBase64URL(value.slice('base64-'.length))).access_token ?? null
  } catch {
    return null
  }
}

/** Quién tiene la sesión abierta. Solo la lee: la renueva `middleware`, que es el que puede guardar la cookie. */
export const getSession = cache(async function getSession(): Promise<Session | null> {
  const token = await accessToken()
  const claims = token ? await readToken(token) : null
  // Un permiso con `client_id` es de una conexión, como la de Claude: no sirve para entrar a la app.
  if (!claims?.sub || claims.client_id) return null
  return {
    userId: claims.sub,
    email: claims.email?.trim().toLowerCase() || null,
    name: nameOf(claims.user_metadata),
    photoUrl: photoOf(claims.user_metadata),
  }
})

export async function auth(): Promise<{ userId: string | null }> {
  return { userId: (await getSession())?.userId ?? null }
}

/** Para abrir, cambiar o cerrar la sesión. Solo en acciones y rutas: una página no puede guardar cookies. */
export async function sessionClient() {
  const [store, requestHeaders] = await Promise.all([cookies(), headers()])
  return createAuthClient({
    getAll: () => store.getAll(),
    setAll: (list) => list.forEach(({ name, value, options }) => store.set(name, value, options)),
  }, clientIp(requestHeaders))
}
