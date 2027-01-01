import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Callout, FilterLink, FilterRow } from '@/components/ui/page-kit'
import { daysBetweenYmd } from '@/lib/billing-utils'
import { formatDay } from '@/lib/format'
import { modality, SMOOTHCOMP_URL, type Tournament } from '@/lib/smoothcomp'
import { countryName, type TournamentList } from '@/lib/tournaments'

/** «en curso», «hoy», «mañana», «en 12 días», «en 7 semanas» o «en 4 meses». */
function countdown(date: string, today: string): string {
  const days = daysBetweenYmd(today, date)
  if (days < 0) return 'en curso'
  if (days === 0) return 'hoy'
  if (days === 1) return 'mañana'
  if (days < 28) return `en ${days} días`
  return days < 84 ? `en ${Math.round(days / 7)} semanas` : `en ${Math.round(days / 30.4)} meses`
}

/** «Santiago, con y sin kimono, en 11 días». */
export function tournamentDetail(t: Tournament, today: string): string {
  return [t.city, modality(t), t.end > t.start && `hasta el ${formatDay(t.end)}`, countdown(t.start, today)].filter(Boolean).join(', ')
}

/** Un campeonato: su nombre lleva a Smoothcomp, donde están las bases y la inscripción. */
export function TournamentItem({ tournament, today, action, children }: {
  tournament: Tournament
  today: string
  action: ReactNode
  children?: ReactNode
}) {
  const { name, url, start } = tournament
  return (
    <li className="flex items-start gap-3 border-t border-row px-5 py-3 md:px-6">
      <time dateTime={start} className="w-13 shrink-0 font-medium tabular-nums">{formatDay(start)}</time>
      <div className="min-w-0 flex-1">
        <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-sm font-medium break-words outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50">
          {name} <ExternalLink aria-label="(se abre en Smoothcomp)" className="mb-0.5 inline size-3.5 text-subtle-foreground" />
        </a>
        <p className="break-words text-muted-foreground">{tournamentDetail(tournament, today)}</p>
        {children}
      </div>
      {action}
    </li>
  )
}

/** El país del club y sus vecinos. Con uno solo no hay nada que elegir. */
export function CountryLinks({ list, active, href, children }: {
  list: TournamentList
  /** El país que se está viendo, si se ve uno. */
  active: string | null
  href: (country: string) => string
  /** Otras formas de ver la lista, antes de los países. */
  children?: ReactNode
}) {
  if (list.countries.length === 1 && !children) return null
  return (
    <FilterRow label="País">
      {children}
      {list.countries.map(({ code, count }) => (
        <FilterLink key={code} href={href(code)} active={active === code} count={count}>{countryName(code)}</FilterLink>
      ))}
    </FilterRow>
  )
}

/** No se pudo leer la lista: se dice, y se deja el camino para verla en su origen. */
export function SmoothcompDown() {
  return (
    <Callout
      action={
        <Button asChild variant="outline">
          <a href={SMOOTHCOMP_URL} target="_blank" rel="noopener noreferrer">Abrir Smoothcomp <ExternalLink /></a>
        </Button>
      }
    >
      Ahora no pudimos leer los campeonatos de Smoothcomp. Volvemos a intentarlo en unos minutos; mientras tanto puedes verlos allá.
    </Callout>
  )
}
