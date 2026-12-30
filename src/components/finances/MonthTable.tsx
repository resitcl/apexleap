import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface MonthRow {
  label: string
  /** Los dos montos que llevan barra: primero lo que se cobra. */
  bars: [number, number]
  /** Los que van solo en cifras. */
  figures: number[]
}

const FILLS = ['bg-success', 'bg-subtle-foreground/70']

// Orillas de cada columna: en celular van justas, para que quepan montos de ocho cifras.
const FIRST = 'pr-1 pl-4 md:pr-3 md:pl-5'
const MIDDLE = 'px-1.5 md:px-3'
const LAST = 'pr-4 pl-1.5 md:pr-5 md:pl-3'

/**
 * Plata mes a mes. Los dos primeros montos llevan su barra, todas en la misma escala: es el gráfico y la
 * tabla a la vez. En celular la barra baja, para que el monto se lea entero, y de las cifras queda la primera.
 */
export function MonthTable({ bars, figures, rows, total, inProgress }: {
  /** Nombres de las columnas con barra. */
  bars: [string, string]
  /** Nombres de las que van solo en cifras. */
  figures: string[]
  rows: MonthRow[]
  /** Pie con la suma de cada columna; `null` donde sumar no dice nada. */
  total?: (number | null)[]
  /** El último mes todavía no termina. */
  inProgress?: boolean
}) {
  const top = Math.max(1, ...rows.flatMap((r) => r.bars))
  const wide = figures.length > 1
  const edge = (i: number) => cn(i === figures.length - 1 ? LAST : MIDDLE, i === 0 ? 'max-md:pr-4' : 'max-md:hidden')

  return (
    // Columnas fijas: las dos de barras miden lo mismo y así se pueden comparar.
    <Table className={cn('table-fixed', wide && 'max-md:text-xs md:min-w-[30rem]')}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(FIRST, 'md:w-32', wide ? 'w-15' : 'w-13')}>Mes</TableHead>
          {bars.map((name, i) => (
            <TableHead key={name} className={MIDDLE}>
              <span aria-hidden className={cn('mr-1.5 inline-block size-2 rounded-xs', FILLS[i])} />
              {name}
            </TableHead>
          ))}
          {figures.map((name, i) => <TableHead key={name} className={cn(edge(i), 'w-27 text-right md:w-34')}>{name}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={row.label}>
            <TableCell className={cn(FIRST, 'font-medium')}>
              {row.label}
              {inProgress && i === rows.length - 1 && <span className="font-normal text-subtle-foreground max-md:hidden"> en curso</span>}
            </TableCell>
            {row.bars.map((value, n) => (
              <TableCell key={n} className={MIDDLE}>
                <span className="flex gap-1 max-md:flex-col md:items-center md:gap-3">
                  <Amount value={value} />
                  <span aria-hidden className="h-2 min-w-0 md:flex-1">
                    <span className={cn('block h-full rounded-r-sm', value > 0 && 'min-w-0.5', FILLS[n])} style={{ width: `${(value / top) * 100}%` }} />
                  </span>
                </span>
              </TableCell>
            ))}
            {row.figures.map((value, n) => <Figure key={n} value={value} className={edge(n)} />)}
          </TableRow>
        ))}
      </TableBody>
      {total && (
        <TableFooter>
          <TableRow className="hover:bg-transparent">
            <TableCell className={FIRST}>Total</TableCell>
            {total.map((value, i) => i < bars.length
              ? <TableCell key={i} className={MIDDLE}><Amount value={value ?? 0} /></TableCell>
              : <Figure key={i} value={value} className={edge(i - bars.length)} />)}
          </TableRow>
        </TableFooter>
      )}
    </Table>
  )
}

function Amount({ value }: { value: number }) {
  return <span className={cn('block tabular-nums md:w-24 md:shrink-0 md:text-right', value === 0 && 'text-subtle-foreground')}>{formatMoney(value)}</span>
}

function Figure({ value, className }: { value: number | null; className: string }) {
  return (
    <TableCell className={cn('text-right font-medium tabular-nums', className, !!value && value < 0 && 'text-danger', value === 0 && 'font-normal text-subtle-foreground')}>
      {value !== null && formatMoney(value)}
    </TableCell>
  )
}
