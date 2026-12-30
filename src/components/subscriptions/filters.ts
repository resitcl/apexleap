export interface SubscriptionFilters {
  search: string
  status: string
  planId: string
  /** Días que faltan para vencer. Solo trae suscripciones activas, así que no se combina con `status`. */
  expiring: string
  /** Llega desde la ficha de una persona. */
  athleteId: string
}

/** Dirección de la lista con esos filtros. Lo vacío no se escribe. */
export function subscriptionsHref(filters: Partial<SubscriptionFilters & { page: string }>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value)
  const text = query.toString()
  return `/dashboard/subscriptions${text && `?${text}`}`
}
