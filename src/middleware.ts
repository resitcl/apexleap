import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { clientIp, createAuthClient } from '@/lib/auth/client'
import { TENANT_ENTRY_SLUG_COOKIE } from '@/lib/constants'

/** Lo que se atiende sin mirar siquiera la sesión: avisos de las pasarelas de pago y telemetría. */
const WITHOUT_SESSION = [
  '/api/payments/flow',
  '/api/webhooks/flow',
  '/api/payments/mercadopago',
  '/api/webhooks/mercadopago',
  '/api/client-errors', // telemetría best-effort; sendBeacon no sigue redirects de auth
  // Conexión con Claude: llega con su propio permiso, que verifica la ruta. Tiene que recibir un 401, no la pantalla de
  // inicio de sesión.
  '/.well-known/',
]

const PUBLIC_ROUTES = [
  '/privacidad',
  '/sign-in',
  '/sign-up',
  '/check-in',
  '/api/attendance',
  '/api/auth',
  // Sin sesión manda al ingreso de ese club, no al general.
  '/api/join',
  '/api/webhooks',
  '/api/payments',
  // Vercel Cron llega sin sesión; la ruta se protege sola con CRON_SECRET.
  '/api/cron',
  // Manda a iniciar sesión por su cuenta, para volver después a la misma solicitud.
  '/oauth/consent',
]

const isPublicRoute = (pathname: string) =>
  pathname === '/' || PUBLIC_ROUTES.some((route) => pathname.startsWith(route)) || /^\/[^/]+\/(signin|signup)$/.test(pathname)

const KNOWN_ROOTS = new Set([
  'sign-in', 'sign-up', 'onboarding', 'dashboard', 'post-auth',
  'super-admin', 'api', 'check-in', 'privacidad', 'oauth', '_next', 'favicon.ico',
])

/** La dirección que tuvo la app antes de `apexleap.cl`: sigue en QR impresos, correos y pagos ya enviados. */
const OLD_HOST = 'apexleap.vercel.app'

/**
 * Adónde mandar a quien abre la dirección antigua: lo mismo, en la nueva. Los avisos de las pasarelas, la conexión con
 * Claude y lo que una pantalla ya abierta esté guardando se atienden donde llegaron, porque no siguen un cambio de sitio.
 */
function newAddress({ method, headers, nextUrl: { pathname, search } }: NextRequest): URL | null {
  const home = process.env.NEXT_PUBLIC_APP_URL
  if (headers.get('host') !== OLD_HOST || !home || new URL(home).host === OLD_HOST) return null
  if (method !== 'GET' && method !== 'HEAD') return null
  // De `/api`, solo lo que alguien abre para entrar: la sesión tiene que quedar en la dirección nueva.
  const isEntry = pathname === '/api/auth/google' || pathname.startsWith('/api/join/')
  if (!isEntry && /^\/(api|mcp|\.well-known)(\/|$)/.test(pathname)) return null
  // El ícono instalado lo lee desde donde se instaló.
  if (pathname.endsWith('/manifest')) return null
  // Por partes: `new URL('//otro.sitio', home)` llevaría a otro sitio.
  const url = new URL(home)
  url.pathname = pathname
  url.search = search
  return url
}

type Cookies = Parameters<NonNullable<Parameters<typeof createAuthClient>[0]['setAll']>>[0]

/** La sesión de quien visita, comprobada y renovada si estaba por vencer. `renewed` son las cookies que hay que guardarle. */
async function openSession(request: NextRequest) {
  let renewed: Cookies = []
  const { auth } = createAuthClient({
    getAll: () => request.cookies.getAll(),
    setAll: (list) => { renewed = list },
  }, clientIp(request.headers))

  const { data: { session }, error } = await auth.getSession()
  // Supabase no responde o pide esperar: la sesión sigue siendo buena, y borrarla obligaría a entrar de nuevo.
  if (error && (isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500)) {
    return { state: 'unknown' as const, renewed: [] }
  }
  const claims = session && (await auth.getClaims(session.access_token).catch(() => null))?.data?.claims
  return { state: claims && !claims.client_id ? 'open' as const : 'closed' as const, renewed }
}

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const moved = newAddress(request)
  if (moved) return NextResponse.redirect(moved)

  // Manifest PWA por slug (`/[slug]/manifest`): debe ser público para que el fetch del navegador no falle.
  if (/^\/[^/]+\/manifest$/.test(pathname) || pathname === '/mcp' || WITHOUT_SESSION.some((p) => pathname.startsWith(p))) {
    return NextResponse.next()
  }

  const { state, renewed } = await openSession(request)
  // La página lee la cookie de la solicitud: tiene que llegarle la recién renovada, no la que mandó el navegador.
  for (const { name, value } of renewed) request.cookies.set(name, value)
  const withSession = (response: NextResponse) => {
    for (const { name, value, options } of renewed) response.cookies.set(name, value, options)
    if (renewed.length > 0) response.headers.set('cache-control', 'private, no-store')
    return response
  }

  const segments = pathname.split('/').filter(Boolean)
  const first = segments[0]
  const isClub = !!first && !KNOWN_ROOTS.has(first)

  if (isClub && segments.length === 1) {
    // `/club` es lo que abre la app instalada. Con la sesión iniciada va directo, sin pasar por la página de ingreso.
    return withSession(NextResponse.redirect(new URL(state === 'closed' ? `/${first}/signin` : `/api/join/${first}`, request.url)))
  }

  if (!isPublicRoute(pathname)) {
    if (state === 'unknown') {
      return new NextResponse('No pudimos comprobar tu sesión. Espera un momento y vuelve a cargar la página.', {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '5' },
      })
    }
    if (state === 'closed') {
      return withSession(
        pathname.startsWith('/api/') || request.method !== 'GET'
          ? NextResponse.json({ error: 'No has iniciado sesión.' }, { status: 401 })
          : NextResponse.redirect(new URL('/sign-in', request.url)),
      )
    }
  }

  const headers = new Headers(request.headers)
  headers.set('x-pathname', pathname)
  const response = withSession(NextResponse.next({ request: { headers } }))
  if (isClub && segments.length === 2 && ['signin', 'signup'].includes(segments[1])) {
    response.cookies.set(TENANT_ENTRY_SLUG_COOKIE, first, {
      path: '/',
      maxAge: 60 * 30, // 30 minutos, solo para completar auth
      sameSite: 'lax',
    })
  }
  return response
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
