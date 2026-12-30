import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import type { EditableMatchRow } from './EditMatchDialog'
import { MatchRowMenu } from './MatchActions'
import { dateDetail, dayMonth, matchOutcome, matchScore } from './match-info'

/**
 * Un partido en una lista: toda la fila lleva a su detalle. Se reparte en columnas según el ancho de
 * la lista y no el de la pantalla, porque también va en la mitad de un detalle.
 */
export function MatchRow({ match, today, competition, isStaff }: {
  match: EditableMatchRow
  /** Fecha de hoy en el club, YYYY-MM-DD. */
  today: string
  /** En qué competencia se juega. Se omite dentro de la propia competencia. */
  competition?: string
  isStaff: boolean
}) {
  const score = matchScore(match)
  const outcome = matchOutcome(match, today)
  return (
    <li className="@container relative border-t border-row transition-colors hover:bg-accent">
      <div className="flex items-start gap-3 px-4 py-2.5 md:px-5 @xl:items-center @xl:gap-4">
        <div className="w-16 shrink-0">
          <p className="font-medium">{dayMonth(match.match_date)}</p>
          <p className="text-xs text-muted-foreground">{dateDetail(match.match_date, match.match_time, today)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <Link
            href={`/dashboard/matches/${match.id}`}
            className="block truncate font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
          >
            {match.opponent ?? 'Rival por definir'}
          </Link>
          <p className="truncate text-muted-foreground">
            {match.is_home ? 'Local' : 'Visita'}{match.location && `, ${match.location}`}
          </p>
          {competition && <p className="truncate text-muted-foreground @3xl:hidden">{competition}</p>}
          <Badge variant={outcome.variant} className="mt-1.5 @xl:hidden">{outcome.label}</Badge>
        </div>
        {competition && <p className="w-1/4 truncate text-muted-foreground @max-3xl:hidden">{competition}</p>}
        <span className="shrink-0 font-semibold tabular-nums @max-xl:empty:hidden @xl:w-16 @xl:text-right">{score && `${score.ours}–${score.theirs}`}</span>
        <span className="w-34 shrink-0 @max-xl:hidden"><Badge variant={outcome.variant}>{outcome.label}</Badge></span>
        {isStaff && <div className="relative z-10 -my-1 -mr-2 shrink-0"><MatchRowMenu match={match} /></div>}
      </div>
    </li>
  )
}
