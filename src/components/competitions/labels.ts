import type { ComponentProps } from 'react'
import type { Badge } from '@/components/ui/badge'
import { dayMonth, shortDate } from '@/components/matches/match-info'

export const COMPETITION_TYPES = [
  { value: 'tournament', label: 'Torneo' },
  { value: 'league', label: 'Liga' },
  { value: 'friendly', label: 'Amistoso' },
  { value: 'championship', label: 'Campeonato' },
] as const

export const COMPETITION_STATUSES = [
  { value: 'upcoming', label: 'Próximo', variant: 'secondary' },
  { value: 'active', label: 'En curso', variant: 'info' },
  { value: 'finished', label: 'Finalizado', variant: 'secondary' },
  { value: 'cancelled', label: 'Cancelado', variant: 'destructive' },
] as const satisfies { value: string; label: string; variant: ComponentProps<typeof Badge>['variant'] }[]

export type CompetitionType = (typeof COMPETITION_TYPES)[number]['value']
export type CompetitionStatus = (typeof COMPETITION_STATUSES)[number]['value']

export const competitionType = (type: string) => COMPETITION_TYPES.find((t) => t.value === type)?.label

export const competitionStatus = (status: string) => COMPETITION_STATUSES.find((s) => s.value === status) ?? COMPETITION_STATUSES[0]

/** «10 oct a 28 ene 2027». El año va solo al final, salvo que cambie entre medio. */
export function dateRange(start: string, end: string | null) {
  if (!end || end === start) return shortDate(start)
  return `${start.slice(0, 4) === end.slice(0, 4) ? dayMonth(start) : shortDate(start)} a ${shortDate(end)}`
}
