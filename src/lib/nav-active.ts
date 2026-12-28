/**
 * Ítem de menú que corresponde a la ruta actual: el `href` más específico que la contiene.
 *
 * Se decide mirando TODOS los ítems a la vez. Si cada uno se evalúa por separado, en
 * `/dashboard/athlete/payments` quedan activos "Mi Portal" (`/dashboard/athlete`) y "Mis Pagos".
 * El prefijo termina en `/` para que `/dashboard/athlete` no calce con `/dashboard/athletes`.
 *
 * Las raíces (`/dashboard`, `/super-admin`) solo se activan con la ruta exacta: si no, se
 * marcarían en cualquier pantalla que no tenga ítem propio.
 */
const EXACT_ONLY = new Set(['/dashboard', '/super-admin'])

export function activeNavHref(pathname: string | null, hrefs: readonly string[]): string | null {
  if (!pathname) return null
  let best: string | null = null
  for (const href of hrefs) {
    const matches = pathname === href || (!EXACT_ONLY.has(href) && pathname.startsWith(`${href}/`))
    if (matches && (best === null || href.length > best.length)) best = href
  }
  return best
}
