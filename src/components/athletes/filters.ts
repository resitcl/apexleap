const KEYS = [
  'search', 'payStatus', 'only', 'status', 'planId', 'subStatus', 'categoryId', 'health',
  'ageMin', 'ageMax', 'debtMin', 'debtMax', 'minAtt', 'sort',
] as const

/** Los filtros de la lista de alumnos, tal como viajan en la dirección. Vacío es «sin filtro». */
export type AthleteFilters = Record<(typeof KEYS)[number], string>

export type AthleteParams = Partial<Record<keyof AthleteFilters | 'page', string>>

/** Situaciones que piden atención. Los avisos del Inicio enlazan con `?only=`. */
export const ATHLETE_SITUATIONS = {
  absent: 'No vienen hace más de 30 días',
  belt: 'Tienen cuatro grados',
  documents: 'Tienen documentos vencidos',
  debt60: 'Deben hace más de 60 días',
  emergency: 'Sin contacto de emergencia',
}

export type AthleteSituation = keyof typeof ATHLETE_SITUATIONS

export const ATHLETE_SORTS = {
  '': 'Nombre',
  created_at: 'Más nuevos primero',
  last_attendance: 'Última asistencia',
  last_payment: 'Último pago',
  debt: 'Mayor deuda',
  paid: 'Más pagado en total',
}

export function readAthleteFilters(params: AthleteParams): AthleteFilters {
  return Object.fromEntries(KEYS.map((key) => [key, params[key] ?? ''])) as AthleteFilters
}

/** Cuántos campos del panel «Filtros» están en uso; un rango cuenta como uno. */
export function countAthleteFields(filters: AthleteFilters): number {
  return [
    filters.only, filters.status, filters.planId, filters.subStatus, filters.categoryId, filters.health,
    filters.ageMin || filters.ageMax, filters.debtMin || filters.debtMax, filters.minAtt, filters.sort,
  ].filter(Boolean).length
}

/** Dirección de la lista con esos filtros. Lo vacío no se escribe. */
export function athletesHref(filters: AthleteParams): string {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value) as [string, string][]).toString()
  return `/dashboard/athletes${query && `?${query}`}`
}
