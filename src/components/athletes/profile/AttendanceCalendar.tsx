import { addDaysYmd, parseYmd } from '@/lib/billing-utils'
import { formatDay, plural } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Un mes (AAAA-MM) con los días en que vino marcados. `days` va como AAAA-MM-DD. */
export function AttendanceCalendar({ month, days, today }: { month: string; days: Set<string>; today: string }) {
  const first = `${month}-01`
  const length = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
  const dates = Array.from({ length }, (_, i) => addDaysYmd(first, i))
  const attended = dates.filter((date) => days.has(date)).map((date) => Number(date.slice(8)))
  const name = formatDay(first, { month: 'long' })

  return (
    <div
      role="img"
      aria-label={attended.length > 0
        ? `En ${name} vino ${plural(attended.length, 'día', 'días')}: ${attended.join(', ')}`
        : `En ${name} no vino`}
      className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums"
    >
      {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((letter, i) => <span key={i} className="py-1 text-subtle-foreground">{letter}</span>)}
      {dates.map((date, i) => (
        <span
          key={date}
          // El primer día parte en su columna; la semana empieza el lunes.
          style={i === 0 ? { gridColumnStart: ((parseYmd(first).getDay() + 6) % 7) + 1 } : undefined}
          className={cn(
            'rounded-md py-1.5',
            days.has(date) ? 'bg-primary-soft font-semibold text-primary' : date > today ? 'text-subtle-foreground' : 'text-muted-foreground',
          )}
        >
          {i + 1}
        </span>
      ))}
    </div>
  )
}
