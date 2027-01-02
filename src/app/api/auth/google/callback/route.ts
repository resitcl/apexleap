import { NextResponse, type NextRequest } from 'next/server'
import { sessionClient } from '@/lib/auth'
import { finishGoogle, GOOGLE_COOKIE, type GoogleAttempt } from '@/lib/auth/google'
import { safePath } from '@/lib/auth/safe-path'

function readAttempt(request: NextRequest): GoogleAttempt | null {
  try {
    return JSON.parse(request.cookies.get(GOOGLE_COOKIE)?.value ?? 'null')
  } catch {
    return null
  }
}

/** Google devuelve aquí a la persona. */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl
  const attempt = readAttempt(request)
  const code = searchParams.get('code')

  const go = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin))
    response.cookies.set(GOOGLE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 })
    return response
  }
  const back = (reason: string) => {
    const url = new URL(safePath(attempt?.from, '/sign-in'), origin)
    url.searchParams.set('google', reason)
    return go(url.pathname + url.search)
  }

  // Tocó «Cancelar» en Google: vuelve al formulario, sin retos.
  if (searchParams.get('error') === 'access_denied') return go(safePath(attempt?.from, '/sign-in'))
  // Sin `state` propio, alguien podría hacerle abrir la sesión de otra persona con un enlace.
  if (!attempt?.state || !code || searchParams.get('state') !== attempt.state) return back('error')

  try {
    const { auth } = await sessionClient()
    const { error } = await auth.signInWithIdToken(await finishGoogle(origin, code, attempt))
    if (error) throw error
  } catch (err) {
    console.error('[google] no se pudo entrar:', err instanceof Error ? err.message : err)
    return back('error')
  }
  return go(safePath(attempt.to, '/post-auth'))
}
