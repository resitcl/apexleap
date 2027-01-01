import { dayMonth } from '@/components/matches/match-info'
import { sortStats, statName } from '@/components/matches/match-stats'
import { Badge } from '@/components/ui/badge'
import { Panel, StatStrip } from '@/components/ui/page-kit'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { AthleteMatchStatsResult } from '@/lib/actions/matches'
import { plural } from '@/lib/format'

type Stats = Record<string, number>

const NUMBER = 'text-right tabular-nums last:pr-4 md:last:pr-5'
const FIRST = 'sticky left-0 bg-card bg-clip-padding pl-5 md:pl-6'

const number = (value: number) => value.toLocaleString('es-CL', { maximumFractionDigits: 1 })
const sum = (stats: Stats, ...keys: string[]) => keys.reduce((total, key) => total + (stats[key] ?? 0), 0)

/** Las cifras que se miran primero. En básquetbol, puntos y rebotes se anotan por separado y se suman aquí. */
function headline(totals: Stats): [label: string, total: number][] {
  if (['pts2', 'pts3', 'ft'].some((key) => key in totals)) {
    return [
      ['Puntos', sum(totals, 'pts2', 'pts3', 'ft')],
      ['Rebotes', sum(totals, 'reb_off', 'reb_def', 'rebound')],
      ['Asistencias', sum(totals, 'ast')],
      ['Robos', sum(totals, 'stl')],
    ]
  }
  return sortStats(Object.keys(totals)).slice(0, 4).map((key) => [statName(key), totals[key]])
}

/** Cómo le ha ido a una persona en los partidos en que el club anotó sus estadísticas. */
export function AthleteMatchStats({ data }: { data: AthleteMatchStatsResult }) {
  const { games, totals, gamesPlayed } = data
  const keys = sortStats(Object.keys(totals))

  return (
    <>
      <StatStrip
        stats={headline(totals).map(([label, total]) => ({
          label,
          value: number(total),
          hint: `${number(total / gamesPlayed)} por partido`,
        }))}
      />

      <Panel flush title="Partido a partido" aside={<span className="text-muted-foreground">{plural(gamesPlayed, 'partido', 'partidos')}</span>}>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={FIRST}>Partido</TableHead>
              <TableHead>Resultado</TableHead>
              {keys.map((key) => <TableHead key={key} className={NUMBER}>{statName(key)}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {games.map((game) => (
              <TableRow key={game.matchId} className="hover:bg-transparent">
                <TableCell className={FIRST}>
                  <span className="block max-w-44 truncate md:max-w-72 font-medium">{game.opponent ?? 'Sin rival'}</span>
                  <span className="block max-w-44 truncate md:max-w-72 text-muted-foreground">
                    {[dayMonth(game.date), game.competition].filter(Boolean).join(', ')}
                  </span>
                </TableCell>
                <TableCell><Score ours={game.ourScore} theirs={game.theirScore} /></TableCell>
                {keys.map((key) => <TableCell key={key} className={NUMBER}>{game.stats[key] ? number(game.stats[key]) : ''}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  )
}

function Score({ ours, theirs }: { ours: number | null; theirs: number | null }) {
  if (ours === null || theirs === null) return <span className="text-subtle-foreground">Sin marcador</span>
  const [variant, word] = ours > theirs ? ['success', 'Ganó'] as const : ours < theirs ? ['destructive', 'Perdió'] as const : ['secondary', 'Empató'] as const
  return <Badge variant={variant} className="tabular-nums">{word} {ours} a {theirs}</Badge>
}
