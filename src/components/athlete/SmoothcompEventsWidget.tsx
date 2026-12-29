import { ExternalLink } from 'lucide-react'
import { DateRow } from '@/components/athlete/DateRow'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/page-kit'
import { Skeleton } from '@/components/ui/skeleton'
import { parseYmd } from '@/lib/billing-utils'
import { getSmoothcompChileEvents } from '@/lib/smoothcomp'

const TITLE = 'Torneos en Chile'
const DAY_MS = 86_400_000

/** «hoy», «mañana» o «en 12 días». Se cuenta desde la fecha, porque el listado se guarda por un día. */
function countdown(date: string, today: string): string {
  const days = Math.round((parseYmd(date).getTime() - parseYmd(today).getTime()) / DAY_MS)
  if (days <= 0) return 'hoy'
  return days === 1 ? 'mañana' : `en ${days} días`
}

/** Próximos torneos de Jiu-Jitsu publicados en Smoothcomp. Va dentro de `Suspense`: consulta otro sitio. */
export async function SmoothcompEventsWidget({ today, className }: { today: string; className?: string }) {
  const events = (await getSmoothcompChileEvents())
    .filter((e) => (e.endDate || e.startDate).slice(0, 10) >= today)
    .slice(0, 6)

  return (
    <Panel
      flush
      title={TITLE}
      aside={
        <Button asChild variant="ghost" size="sm" className="-mr-2">
          <a href="https://smoothcomp.com/en/events/upcoming" target="_blank" rel="noopener noreferrer">
            Ver en Smoothcomp <ExternalLink />
          </a>
        </Button>
      }
      className={className}
    >
      {events.length > 0 ? (
        <ul>
          {events.map((e) => (
            <DateRow
              key={e.url}
              date={e.startDate.slice(0, 10)}
              title={e.name}
              detail={[e.city, countdown(e.startDate, today)].filter(Boolean).join(', ')}
              href={e.url}
            />
          ))}
        </ul>
      ) : (
        <p className="border-t border-row px-4 py-6 text-muted-foreground md:px-5">No hay torneos publicados por ahora.</p>
      )}
    </Panel>
  )
}

export function SmoothcompEventsSkeleton({ className }: { className?: string }) {
  return (
    <Panel flush title={TITLE} className={className}>
      <div aria-hidden>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 border-t border-row px-4 py-3 md:px-5">
            <Skeleton className="h-4 w-13" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}
