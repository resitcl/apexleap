export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { NoProfile } from "@/components/athlete/NoProfile"
import { PageHeader } from "@/components/shell/PageHeader"
import { GoingButton } from "@/components/tournaments/GoingButton"
import { CountryLinks, SmoothcompDown, TournamentItem } from "@/components/tournaments/TournamentList"
import { Badge } from "@/components/ui/badge"
import { EmptyState, Page, Panel } from "@/components/ui/page-kit"
import { getClubSportType } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { isBjj } from "@/lib/belt-progression"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { tournamentIdIn } from "@/lib/smoothcomp"
import { countryName, getClubEntries, getClubPicks, getMyEntries, getTournamentList } from "@/lib/tournaments"

export const metadata = { title: "Próximos campeonatos" }

export default async function AthleteTournamentsPage({ searchParams }: { searchParams: Promise<{ pais?: string }> }) {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")
  if (!isBjj(await getClubSportType())) redirect("/dashboard/athlete")

  const today = todayYmd(await getClubTimeZone())
  const [{ pais }, mine, list, picks, everyone] = await Promise.all([
    searchParams,
    getMyEntries(),
    getTournamentList(today),
    // Quién más va es un extra: si falla, la lista se muestra igual.
    getClubPicks(today).catch(() => new Set<number>()),
    getClubEntries().catch(() => []),
  ])
  if (!mine) return <NoProfile />

  const going = new Set(mine.entries.map((entry) => tournamentIdIn(entry.url)))
  const others = (id: number) =>
    everyone.filter(({ athlete, entry }) => athlete.id !== mine.athleteId && tournamentIdIn(entry.url) === id).length
  const country = list && (list.countries.find(({ code }) => code === pais)?.code ?? list.home)
  const tournaments = list?.tournaments.filter((t) => t.country === country) ?? []

  return (
    <Page>
      <PageHeader description="Marca «Voy» para que tu profesor lo sepa. La inscripción se hace en Smoothcomp." />

      {!list ? <SmoothcompDown /> : (
        <>
          <CountryLinks list={list} active={country} href={(code) => `/dashboard/athlete/tournaments?pais=${code}`} />

          {tournaments.length === 0 ? (
            <EmptyState title={`No hay campeonatos publicados en ${countryName(country!)}`} description="Cuando un organizador publique uno en Smoothcomp, aparecerá aquí." />
          ) : (
            <Panel flush title={`Próximos en ${countryName(country!)}`}>
              <ul>
                {tournaments.map((t) => {
                  const count = others(t.id)
                  return (
                    <TournamentItem
                      key={t.id}
                      tournament={t}
                      today={today}
                      action={<GoingButton tournamentId={t.id} name={t.name} by="me" active={going.has(t.id)} />}
                    >
                      {(picks.has(t.id) || count > 0) && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                          {picks.has(t.id) && <Badge variant="secondary">Va tu academia</Badge>}
                          {count > 0 && (count === 1 ? "Va 1 compañero" : `Van ${count} compañeros`)}
                        </p>
                      )}
                    </TournamentItem>
                  )
                })}
              </ul>
            </Panel>
          )}
        </>
      )}
    </Page>
  )
}
