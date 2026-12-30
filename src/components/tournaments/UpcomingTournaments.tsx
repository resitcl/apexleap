import Link from 'next/link'
import type { ClubEvent } from '@/components/athlete/agenda'
import { DateRow } from '@/components/athlete/DateRow'
import { tournamentDetail } from '@/components/tournaments/TournamentList'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/page-kit'
import { Skeleton } from '@/components/ui/skeleton'
import { tournamentIdIn } from '@/lib/smoothcomp'
import { countryName, getTournamentList } from '@/lib/tournaments'

const SHOWN = 4

/** Los que vienen, para el inicio del alumno. Va dentro de `Suspense`: consulta otro sitio. */
export async function UpcomingTournaments({ today, going, picked, className }: {
  today: string
  /** A cuáles marcó que va. */
  going: ReadonlySet<number | null>
  /** A los que va la academia, como están en su calendario. */
  picked: ClubEvent[]
  className?: string
}) {
  const list = await getTournamentList(today)
  const isPicked = (id: number) => picked.some((e) => tournamentIdIn(e.href) === id)
  const isChosen = (id: number) => going.has(id) || isPicked(id)
  const listed = list?.tournaments.filter((t) => t.country === list.home || isChosen(t.id)) ?? []
  const rows = [
    ...listed.map((t) => ({ id: t.id, date: t.start, name: t.name, detail: tournamentDetail(t, today), url: t.url, isHome: t.country === list!.home })),
    // Los de la academia se muestran igual si Smoothcomp no responde.
    ...picked.flatMap(({ date, name, detail, href }) => {
      const id = tournamentIdIn(href)
      return id && !listed.some((t) => t.id === id) ? [{ id, date, name, detail, url: href, isHome: false }] : []
    }),
  ]
    // Aquellos a los que ya decidió ir él o su academia no se quedan fuera porque haya otros antes.
    .sort((a, b) => Number(isChosen(b.id)) - Number(isChosen(a.id)) || a.date.localeCompare(b.date))
    .slice(0, SHOWN)
    .sort((a, b) => a.date.localeCompare(b.date))
  // En el inicio basta con lo que hay: que falte o no se haya podido leer se explica en su propia pantalla.
  if (rows.length === 0) return null

  return (
    <Panel
      flush
      title={list && rows.every((row) => row.isHome) ? `Campeonatos en ${countryName(list.home)}` : 'Campeonatos'}
      aside={<Button asChild variant="ghost" size="sm" className="-mr-2"><Link href="/dashboard/athlete/tournaments">Ver todos</Link></Button>}
      className={className}
    >
      <ul>
        {rows.map(({ id, date, name, detail, url }) => (
          <DateRow
            key={id}
            date={date}
            title={name}
            detail={<>{detail}{isPicked(id) && <span className="mt-1 block"><Badge variant="secondary">Va tu academia</Badge></span>}</>}
            aside={going.has(id) && <Badge>Vas</Badge>}
            href={url}
          />
        ))}
      </ul>
    </Panel>
  )
}

export function UpcomingTournamentsSkeleton({ className }: { className?: string }) {
  return (
    <Panel flush title="Campeonatos" className={className}>
      <div aria-hidden>
        {Array.from({ length: SHOWN }, (_, i) => (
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
