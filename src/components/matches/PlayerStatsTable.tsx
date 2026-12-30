import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { sortStats, statName } from './match-stats'

/** Una fila por persona y una columna por cada estadística que alguien tenga. Va en un `Panel flush`. */
export function PlayerStatsTable({ rows, athleteLabel }: {
  rows: { id: string; name: string; stats: Record<string, number> }[]
  athleteLabel: string
}) {
  const columns = sortStats(rows.flatMap((r) => Object.keys(r.stats)))
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="sticky left-0 bg-card bg-clip-padding pl-4 md:pl-5">{athleteLabel}</TableHead>
          {columns.map((key) => <TableHead key={key} className="text-right last:pr-4 md:last:pr-5">{statName(key)}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} className="hover:bg-transparent">
            <TableCell className="sticky left-0 bg-card bg-clip-padding pl-4 font-medium md:pl-5">{r.name}</TableCell>
            {columns.map((key) => (
              <TableCell key={key} className="text-right tabular-nums last:pr-4 md:last:pr-5">{r.stats[key]?.toLocaleString('es-CL')}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
