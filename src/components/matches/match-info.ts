import type { ComponentProps } from 'react'
import type { Badge } from '@/components/ui/badge'

/** Cómo se dice en pantalla lo que se guarda de un partido. */

export type MatchInfo = {
  match_date: string
  match_time?: string | null
  location: string | null
  is_home: boolean
  home_score: number | null
  away_score: number | null
  status: string
}

export const MATCH_STATUSES = [
  { value: 'scheduled', label: 'Programado' },
  { value: 'in_progress', label: 'En juego' },
  { value: 'finished', label: 'Finalizado' },
]

/** El marcador visto desde el club: primero el nuestro, se juegue de local o de visita. */
export function matchScore({ is_home, home_score, away_score }: Pick<MatchInfo, 'is_home' | 'home_score' | 'away_score'>) {
  const [ours, theirs] = is_home ? [home_score, away_score] : [away_score, home_score]
  return ours == null || theirs == null ? null : { ours, theirs }
}

/** En qué está o cómo terminó un partido. `today` es la fecha del club (YYYY-MM-DD). */
export function matchOutcome(match: MatchInfo, today: string): { label: string; variant: ComponentProps<typeof Badge>['variant'] } {
  if (match.status === 'in_progress') return { label: 'En juego', variant: 'info' }

  const score = matchScore(match)
  const played = match.status === 'finished' || match.match_date < today
  if (played && score) {
    if (score.ours === score.theirs) return { label: 'Empate', variant: 'secondary' }
    return score.ours > score.theirs ? { label: 'Victoria', variant: 'success' } : { label: 'Derrota', variant: 'destructive' }
  }
  if (played && match.status === 'scheduled') return { label: 'Falta el resultado', variant: 'warning' }
  return { label: MATCH_STATUSES.find((s) => s.value === match.status)?.label ?? match.status, variant: 'secondary' }
}

/** Fecha de calendario (YYYY-MM-DD). Al mediodía, para que ninguna zona horaria la corra de día. */
const formatYmd = (ymd: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${ymd.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CL', options)

/** «5 dic» */
export const dayMonth = (ymd: string) => formatYmd(ymd, { day: 'numeric', month: 'short' })

/** «5 dic 2026» */
export const shortDate = (ymd: string) => formatYmd(ymd, { day: 'numeric', month: 'short', year: 'numeric' })

/** «sábado 5 de diciembre», con el año si se pide. */
export const longDate = (ymd: string, withYear = false) =>
  formatYmd(ymd, { weekday: 'long', day: 'numeric', month: 'long', ...(withYear && { year: 'numeric' }) }).replace(',', '')

/** «20:00» */
export const clock = (time: string | null | undefined) => time?.slice(0, 5) ?? ''

/** Lo que va bajo el día en una lista: «sáb 20:00» si está cerca de hoy, o el año si quedó lejos. */
export function dateDetail(ymd: string, time: string | null | undefined, today: string) {
  const days = Math.abs(Date.parse(ymd.slice(0, 10)) - Date.parse(today)) / 86_400_000
  return days > 180 ? ymd.slice(0, 4) : `${formatYmd(ymd, { weekday: 'short' })} ${clock(time)}`.trim()
}
