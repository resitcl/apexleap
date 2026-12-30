export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronDown } from "lucide-react"
import { Belt } from "@/components/athlete/belt-visual"
import { PageHeader } from "@/components/shell/PageHeader"
import { GoingButton } from "@/components/tournaments/GoingButton"
import { Medal } from "@/components/tournaments/Medal"
import { CountryLinks, SmoothcompDown, TournamentItem } from "@/components/tournaments/TournamentList"
import { EmptyState, FilterLink, Page, Panel } from "@/components/ui/page-kit"
import { getClubSportType, requireClubStaffPage } from "@/lib/actions/club-context"
import { isBjj, rankName } from "@/lib/belt-progression"
import { addDaysYmd, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, plural } from "@/lib/format"
import { placingCategory, weightName } from "@/lib/martial-arts-tournament-results"
import { tournamentIdIn } from "@/lib/smoothcomp"
import { countryName, getClubEntries, getClubPicks, getTournamentList, type Competitor } from "@/lib/tournaments"

export const metadata = { title: "Campeonatos" }

const MEDALS = [
  { tier: "gold", one: "oro", many: "oros" },
  { tier: "silver", one: "plata", many: "platas" },
  { tier: "bronze", one: "bronce", many: "bronces" },
] as const
const MEDALS_SHOWN = 10

const BASE = "/dashboard/tournaments"

export default async function TournamentsPage({ searchParams }: { searchParams: Promise<{ pais?: string; ver?: string }> }) {
  await requireClubStaffPage()
  const sport = await getClubSportType()
  if (!isBjj(sport)) redirect("/dashboard")

  const today = todayYmd(await getClubTimeZone())
  const [{ pais, ver }, list, picks, entries] = await Promise.all([
    searchParams,
    getTournamentList(today),
    getClubPicks(today),
    getClubEntries(),
  ])

  const competitors = new Map<number, Competitor[]>()
  for (const { athlete, entry } of entries) {
    const id = tournamentIdIn(entry.url)
    if (id) competitors.set(id, [...(competitors.get(id) ?? []), athlete])
  }
  const ours = list?.tournaments.filter((t) => picks.has(t.id) || competitors.has(t.id)) ?? []
  const showOurs = ver === "nuestros" && ours.length > 0
  const country = list && (list.countries.find(({ code }) => code === pais)?.code ?? list.home)
  const shown = showOurs ? ours : list?.tournaments.filter((t) => t.country === country) ?? []

  const since = addDaysYmd(today, -365)
  const medals = entries
    .flatMap(({ athlete, entry }) => {
      const date = entry.date
      return date && date > since && date <= today ? (entry.results ?? []).map((placing) => ({ athlete, event: entry.event_name, date, placing })) : []
    })
    .filter(({ placing }) => MEDALS.some(({ tier }) => tier === placing.medal))
    .sort((a, b) => b.date.localeCompare(a.date))

  return (
    <Page>
      <PageHeader description="Marca «Vamos» y el campeonato queda en el calendario, a la vista de tus alumnos." />

      {list && (
        <CountryLinks list={list} active={showOurs ? null : country} href={(code) => `${BASE}?pais=${code}`}>
          {ours.length > 0 && <FilterLink href={`${BASE}?ver=nuestros`} active={showOurs} count={ours.length}>Donde vamos</FilterLink>}
        </CountryLinks>
      )}

      <div className={medals.length > 0 ? "grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : undefined}>
        {!list ? <SmoothcompDown /> : shown.length === 0 ? (
          <EmptyState title={`No hay campeonatos publicados en ${countryName(country!)}`} description="Cuando un organizador publique uno en Smoothcomp, aparecerá aquí." />
        ) : (
          <Panel flush title={showOurs ? "Donde vamos" : `Próximos en ${countryName(country!)}`}>
            <ul>
              {shown.map((t) => (
                <TournamentItem
                  key={t.id}
                  tournament={t}
                  today={today}
                  action={<GoingButton tournamentId={t.id} name={t.name} by="club" active={picks.has(t.id)} />}
                >
                  <Competitors people={competitors.get(t.id)} />
                </TournamentItem>
              ))}
            </ul>
          </Panel>
        )}

        {medals.length > 0 && (
          <Panel flush title="Medallas de los últimos 12 meses">
            <p className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-3 md:px-5">
              {MEDALS.map(({ tier, one, many }) => {
                const count = medals.filter(({ placing }) => placing.medal === tier).length
                return count > 0 && <span key={tier} className="inline-flex items-center gap-1.5 font-medium"><Medal tier={tier} />{plural(count, one, many)}</span>
              })}
            </p>
            <ul>
              {medals.slice(0, MEDALS_SHOWN).map(({ athlete, event, date, placing }) => (
                <li key={athlete.id + placing.id} className="border-t border-row px-4 py-3 md:px-5">
                  <p className="flex items-center gap-2">
                    <Medal tier={placing.medal} />
                    <Link href={`/dashboard/athletes/${athlete.id}`} className="min-w-0 truncate font-medium hover:underline">{athlete.name}</Link>
                  </p>
                  <p className="break-words text-muted-foreground">
                    {event}, {formatDay(date, { day: "numeric", month: "short", ...(date.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) })}
                  </p>
                  <p className="break-words text-muted-foreground">{placingCategory(sport!, placing)}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </Page>
  )
}

/** Quiénes marcaron «Voy», con lo que se necesita para inscribirlos o acompañarlos. */
function Competitors({ people }: { people: Competitor[] | undefined }) {
  if (!people) return null
  return (
    <details className="group mt-1">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm font-medium text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:min-h-11 [&::-webkit-details-marker]:hidden">
        {people.length === 1 ? "Va 1 alumno" : `Van ${people.length} alumnos`}
        <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mt-1 space-y-1.5">
        {[...people].sort((a, b) => a.name.localeCompare(b.name, "es")).map(({ id, name, rank, weightClass }) => (
          <li key={id} className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <Link href={`/dashboard/athletes/${id}`} className="font-medium hover:underline">{name}</Link>
            {rank && <Belt {...rank} small label={`Cinturón ${rankName(rank).toLowerCase()}`} />}
            {weightName(weightClass) && <span className="text-muted-foreground">{weightName(weightClass)}</span>}
          </li>
        ))}
      </ul>
    </details>
  )
}
