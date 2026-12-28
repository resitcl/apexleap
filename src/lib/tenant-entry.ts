/**
 * Entrada al portal desde un enlace del club (correos, marcadores).
 *
 * El enlace pasa por `/[slug]/signin` y no directo por `/dashboard/...` porque el panel muestra el
 * club de la cookie: con varios clubes, un enlace directo abriría el último usado y no el que envió
 * el correo. `/[slug]/signin` pide sesión si falta y sigue a `/api/join/[slug]`, que fija el club.
 */

/**
 * Destinos permitidos tras entrar. `next` es una clave de esta lista, nunca una ruta: así el enlace
 * no puede usarse para redirigir a un sitio externo.
 */
const TENANT_ENTRY_DESTINATIONS = {
  payments: '/dashboard/athlete/payments',
} as const

type TenantEntryNext = keyof typeof TENANT_ENTRY_DESTINATIONS

function parseTenantEntryNext(value: unknown): TenantEntryNext | null {
  return typeof value === 'string' && Object.hasOwn(TENANT_ENTRY_DESTINATIONS, value)
    ? (value as TenantEntryNext)
    : null
}

/** Ruta final para el `next` recibido, o null si falta o no está permitido. */
export function tenantEntryDestination(next: unknown): string | null {
  const key = parseTenantEntryNext(next)
  return key ? TENANT_ENTRY_DESTINATIONS[key] : null
}

/** Agrega `next` a una ruta del flujo de entrada; lo descarta si no está permitido. */
export function withTenantEntryNext(path: string, next: unknown): string {
  const key = parseTenantEntryNext(next)
  return key ? `${path}?next=${key}` : path
}

/** Ruta (sin dominio) a "Mis Pagos" del club indicado. */
export function athletePaymentsEntryPath(clubSlug: string): string {
  return clubSlug
    ? withTenantEntryNext(`/${clubSlug}/signin`, 'payments')
    : TENANT_ENTRY_DESTINATIONS.payments
}
