export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { MatchRow } from "@/components/matches/MatchRow"
import { matchScore } from "@/components/matches/match-info"
import type { EditableMatchRow } from "@/components/matches/EditMatchDialog"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, EmptyState, Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { getMyMatches } from "@/lib/actions/athlete-enrollment"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"

export const metadata = { title: "Partidos" }

type Match = EditableMatchRow & { competitions: { id: string; name: string } | null }

export default async function AthleteMatchesPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const [today, loaded] = await Promise.all([
    getClubTimeZone().then(todayYmd),
    getMyMatches().catch(() => null) as Promise<Match[] | null>,
  ])
  const matches = loaded ?? []

  const finished = matches.filter((m) => m.status === "finished")
  const results = finished.map(matchScore)
  const wins = results.filter((r) => r && r.ours > r.theirs).length
  const draws = results.filter((r) => r && r.ours === r.theirs).length

  // Vienen del más nuevo al más antiguo: lo jugado se deja así y lo que falta parte por el más cercano.
  const isPast = (m: Match) => m.status === "finished" || (m.status !== "in_progress" && m.match_date < today)
  const groups = [
    { title: "Por jugar", rows: matches.filter((m) => !isPast(m)).reverse(), empty: "No tienes partidos por jugar." },
    { title: "Jugados", rows: matches.filter(isPast), empty: "Aquí quedarán los resultados." },
  ]

  return (
    <Page>
      <PageHeader title="Partidos" />

      {!loaded && <Callout tone="danger">No pudimos cargar tus partidos. Recarga la página para intentarlo de nuevo.</Callout>}

      {loaded && matches.length === 0 && (
        <EmptyState title="Todavía no tienes partidos" description="Cuando el club te cite a uno, aparecerá aquí con su resultado." />
      )}

      {finished.length > 0 && (
        <StatStrip
          stats={[
            { label: "Jugados", value: finished.length },
            { label: "Victorias", value: wins },
            { label: "Empates", value: draws },
            { label: "Derrotas", value: finished.length - wins - draws },
          ]}
        />
      )}

      {matches.length > 0 && groups.map(({ title, rows, empty }) => (
        <Panel key={title} flush title={title}>
          {rows.length === 0 ? (
            <p className="border-t border-row px-5 py-6 text-muted-foreground md:px-6">{empty}</p>
          ) : (
            <ul>
              {rows.map((m) => (
                <MatchRow key={m.id} match={m} today={today} competition={m.competitions?.name ?? "Amistoso"} isStaff={false} />
              ))}
            </ul>
          )}
        </Panel>
      ))}
    </Page>
  )
}
