import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'

export const SESSION_COOKIE = 'apex-session'

/**
 * Habla con Supabase por la persona que tiene la sesión. Solo se usa en el servidor: la sesión va en una cookie que el
 * navegador no puede leer, y ni ella ni la llave pública de la base llegan a la página.
 *
 * @param ip la de la persona. Sin ella, Supabase cuenta los intentos de todos como si fueran de uno solo. Exige una
 * llave `sb_secret_…`; con la antigua, no se envía.
 */
export function createAuthClient(cookies: CookieMethodsServer, ip?: string | null) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const forward = ip && secret.startsWith('sb_secret_')
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    forward ? secret : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies,
      cookieOptions: {
        name: SESSION_COOKIE,
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
      ...(forward && { global: { headers: { 'sb-forwarded-for': ip } } }),
    },
  )
}

export const clientIp = (headers: Headers) => headers.get('x-forwarded-for')?.split(',')[0].trim() || null
