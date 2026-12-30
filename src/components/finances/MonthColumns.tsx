import { Panel } from '@/components/ui/page-kit'
import { cn } from '@/lib/utils'

/** Una cantidad por mes, en columnas con su valor encima. */
export function MonthColumns({ title, months, empty }: {
  title: string
  months: { label: string; count: number }[]
  /** Qué decir si no hubo nada en ningún mes. */
  empty: string
}) {
  const top = Math.max(...months.map((m) => m.count))
  const total = months.reduce((sum, m) => sum + m.count, 0)

  return (
    <Panel
      title={title}
      aside={total > 0 && <span className="text-muted-foreground tabular-nums">{total.toLocaleString('es-CL')} en {months.length} meses</span>}
    >
      {total === 0 ? (
        <p className="flex h-42 items-center justify-center text-center text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex text-center text-xs tabular-nums">
          {months.map((m) => (
            <li key={m.label} className="min-w-0 flex-1">
              <span className="flex h-36 flex-col items-center justify-end gap-1 border-b border-input px-1">
                <span className={cn('font-medium', m.count === 0 && 'font-normal text-subtle-foreground')}>{m.count.toLocaleString('es-CL')}</span>
                {m.count > 0 && (
                  <span aria-hidden className="min-h-0.5 w-full max-w-10 shrink-0 rounded-t-sm bg-subtle-foreground/70" style={{ height: `${(m.count / top) * 80}%` }} />
                )}
              </span>
              {/* Llega como «dic 26»: en seis meses el año no hace falta. */}
              <span className="mt-1.5 block text-muted-foreground">{m.label.split(' ')[0]}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
