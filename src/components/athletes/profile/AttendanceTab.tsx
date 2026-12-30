import { capitalize, longDay } from '@/components/calendar/format'
import { Badge } from '@/components/ui/badge'
import { EmptyState, Panel, rowClass, StatStrip } from '@/components/ui/page-kit'
import { weeksInARow } from '@/lib/athlete-rules'
import { formatInClubZone } from '@/lib/billing-utils'
import { dayAgo, formatDay, plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AttendanceCalendar } from './AttendanceCalendar'
import type { ProfileVisit } from './data'

const RECENT = 20

/** El mes (AAAA-MM) de `today` menos `offset`. */
export function monthBefore(today: string, offset: number): string {
  const months = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 - offset
  return `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, '0')}`
}

export function AttendanceTab({ visits, today, timeZone, noun }: {
  visits: ProfileVisit[]
  today: string
  timeZone: string
  /** «clase» y «clases», o «entrenamiento»: como se llaman en este deporte. */
  noun: { one: string; many: string }
}) {
  if (visits.length === 0) {
    return <EmptyState title="Todavía no ha venido" description="Su asistencia aparecerá aquí desde la primera vez que la marque o la registres." />
  }

  const valid = visits.filter((v) => v.valid)
  const days = new Set(valid.map((v) => v.day))
  const inMonth = (month: string) => valid.filter((v) => v.day.startsWith(month)).length
  const weeks = weeksInARow([...days], today)

  return (
    <>
      <StatStrip
        stats={[
          { label: `${capitalize(noun.many)} este mes`, value: inMonth(monthBefore(today, 0)) },
          { label: 'El mes pasado', value: inMonth(monthBefore(today, 1)) },
          { label: 'Semanas seguidas', value: weeks, hint: weeks === 0 ? 'no vino esta semana ni la anterior' : undefined },
          { label: 'Última vez', value: valid.length > 0 ? capitalize(dayAgo(valid[0].day, today)) : 'Nunca' },
        ]}
      />

      <Panel title="Últimos tres meses">
        {/* En celular van uno bajo el otro, y primero el mes actual. */}
        <div className="flex flex-col-reverse gap-x-10 gap-y-6 md:grid md:grid-cols-3">
          {[2, 1, 0].map((offset) => {
            const month = monthBefore(today, offset)
            return (
              <div key={month} className="grid content-start gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-medium">{capitalize(formatDay(`${month}-01`, { month: 'long' }))}</h3>
                  <span className="text-muted-foreground tabular-nums">{plural(inMonth(month), noun.one, noun.many)}</span>
                </div>
                <AttendanceCalendar month={month} days={days} today={today} />
              </div>
            )
          })}
        </div>
      </Panel>

      <Panel flush title="Últimas asistencias" aside={<span className="text-muted-foreground tabular-nums">{valid.length.toLocaleString('es-CL')} en total</span>}>
        <ul>
          {visits.slice(0, RECENT).map((v) => (
            <li key={v.id} className={cn(rowClass, 'border-t')}>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{capitalize(longDay(v.day))}</span>
                {v.className && <span className="block text-muted-foreground">{v.className}</span>}
              </span>
              {!v.valid && <Badge variant="destructive">No válida</Badge>}
              <span className="text-muted-foreground tabular-nums">{formatInClubZone(v.at, { hour: '2-digit', minute: '2-digit' }, timeZone)}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
