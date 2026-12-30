import type { ReactNode } from 'react'
import { Panel, StatStrip } from '@/components/ui/page-kit'
import { formatDay } from '@/lib/format'
import { aggregateTournamentStats, formatTournamentPlacingLine, type CompetitorDefaults } from '@/lib/martial-arts-tournament-results'
import { getMartialArtsFederationOptions, lastDayOf, type TournamentHistoryEntry } from '@/lib/sport-fields'
import { Medal } from './Medal'
import { AddResultButton, TournamentMenu } from './TournamentDialogs'

/** Los campeonatos de un alumno: sus medallas, los que vienen y los que ya hizo. */
export function TournamentRecord({ entries, sportType, today, label, aheadTitle, aside, edit }: {
  entries: TournamentHistoryEntry[]
  sportType: string
  today: string
  /** «Campeonatos» o «Torneos», como se llaman en este deporte. */
  label: string
  /** «Donde vas», o «Donde va» si lo mira otra persona. */
  aheadTitle: string
  /** Junto al título de la primera lista. */
  aside?: ReactNode
  /** Para quien puede cargar resultados y corregir cada uno: quien compitió o, con `athleteId`, el equipo. */
  edit?: { defaults: CompetitorDefaults; athleteId?: string }
}) {
  const byDate = [...entries].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const isAhead = (e: TournamentHistoryEntry) => (lastDayOf(e) ?? '') >= today && !e.results?.length
  const ahead = byDate.filter(isAhead)
  const past = byDate.filter((e) => !isAhead(e)).reverse()
  const stats = aggregateTournamentStats(past)
  const federations = getMartialArtsFederationOptions(sportType)

  const row = (e: TournamentHistoryEntry) => (
    <li key={e.id} className="flex items-start gap-3 border-t border-row px-4 py-3 md:px-5">
      <span className="w-13 shrink-0 leading-tight font-medium tabular-nums">
        {e.date ? (
          <time dateTime={e.date}>
            {formatDay(e.date)}
            {e.date.slice(0, 4) !== today.slice(0, 4) && <span className="block text-xs font-normal text-muted-foreground">{e.date.slice(0, 4)}</span>}
          </time>
        ) : '—'}
      </span>
      <div className="min-w-0 flex-1 break-words">
        <h3 className="font-medium">
          {e.url
            ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="rounded-sm outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50">{e.event_name}</a>
            : e.event_name || 'Sin nombre'}
        </h3>
        {e.federation && <p className="text-muted-foreground">{federations.find((f) => f.value === e.federation)?.label ?? e.federation}</p>}
        {e.end_date && <p className="text-muted-foreground">Hasta el {formatDay(e.end_date)}</p>}
        {!!e.results?.length && (
          <ul className="mt-1.5 space-y-1">
            {e.results.map((placing) => (
              <li key={placing.id} className="flex items-baseline gap-2"><Medal tier={placing.medal} />{formatTournamentPlacingLine(sportType, placing)}</li>
            ))}
          </ul>
        )}
        {e.achievements?.trim() && <p className="mt-1.5 whitespace-pre-line">{e.achievements.trim()}</p>}
        {e.notes?.trim() && <p className="mt-1.5 whitespace-pre-line text-muted-foreground">{e.notes.trim()}</p>}
        {edit && !isAhead(e) && !e.results?.length && !e.achievements?.trim() && (
          <div className="mt-2"><AddResultButton entry={e} sportType={sportType} {...edit} /></div>
        )}
      </div>
      {edit && <div className="-mr-2"><TournamentMenu entry={e} sportType={sportType} {...edit} /></div>}
    </li>
  )

  return (
    <>
      {stats.results > 0 && (
        <StatStrip
          stats={[
            { label, value: stats.tournaments },
            { label: 'Oro', value: stats.gold },
            { label: 'Plata', value: stats.silver },
            { label: 'Bronce', value: stats.bronze },
          ]}
        />
      )}
      {ahead.length > 0 && <Panel flush title={aheadTitle} aside={aside}><ul>{ahead.map(row)}</ul></Panel>}
      {past.length > 0 && <Panel flush title="Historial" aside={ahead.length === 0 && aside}><ul>{past.map(row)}</ul></Panel>}
    </>
  )
}
