import Link from 'next/link'
import { formatDay, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Lo cobrado mes a mes, como columnas que se levantan detrás de la hoja. La del mes actual va llena hasta lo
 * cobrado y, en tono suave, hasta donde llegaría si pagan todos. El monto de cada mes sale al pasar por encima.
 */
export function IncomeHorizon({ months, goal }: { months: { month: string; amount: number }[]; goal: number }) {
  const max = Math.max(goal, ...months.map((m) => m.amount), 1)
  const height = (amount: number) => `${Math.max(2, (amount / max) * 100)}%`
  const last = months.length - 1

  return (
    <ol aria-label="Cobrado en los últimos doce meses" className="flex h-32 gap-1.5 md:h-44 lg:h-64 lg:gap-2">
      {months.map(({ month, amount }, i) => {
        const day = `${month}-01`
        const now = i === last
        return (
          <li key={month} className="group relative flex min-w-0 flex-1 flex-col justify-end">
            <Link
              href={`/dashboard/payments?status=paid&paidFrom=${day}&paidTo=${lastDay(month)}`}
              aria-label={`${formatDay(day, { month: 'long', year: 'numeric' })}: ${formatMoney(amount)}`}
              className="absolute inset-0 z-1 rounded-t-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
            />
            <span aria-hidden className="relative flex min-h-0 flex-1 flex-col justify-end">
              <span
                className={cn(
                  'pointer-events-none absolute bottom-full z-2 mb-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-primary-foreground tabular-nums opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100',
                  i < 3 ? 'left-0' : i > last - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                )}
              >
                {formatMoney(amount)}
              </span>
              {now && goal > amount && <span className="absolute inset-x-0 bottom-0 rounded-t-lg border-2 border-b-0 border-dashed border-foreground/45 lg:rounded-t-xl" style={{ height: height(goal) }} />}
              <span
                className={cn(
                  'relative grow-y rounded-t-lg transition-colors duration-200 lg:rounded-t-xl',
                  now ? 'bg-primary' : 'bg-foreground/22 group-hover:bg-foreground/50',
                )}
                style={{ height: height(amount), animationDelay: `${i * 28}ms` }}
              />
            </span>
            <span aria-hidden className={cn('relative pt-2 pb-3 text-center text-xs', now ? 'font-semibold' : 'text-subtle-foreground')}>
              {formatDay(day, { month: 'short' }).slice(0, 3)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

const lastDay = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`
}
