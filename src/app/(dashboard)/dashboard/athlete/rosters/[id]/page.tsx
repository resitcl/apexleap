export const dynamic = "force-dynamic"

import { notFound } from "next/navigation"
import { callUpAnswer, competitionName } from "@/components/athlete/call-up"
import { longDate } from "@/components/matches/match-info"
import { parseLiveScore } from "@/components/rosters/live-score"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { DataList, Page, Panel } from "@/components/ui/page-kit"
import { getMyRosterById } from "@/lib/actions/athlete-enrollment"
import { todayYmd } from "@/lib/billing-utils"
import { getClubVocab } from "@/lib/actions/club-context"
import { getClubTimeZone } from "@/lib/club-timezone"
import { isRosterTitular } from "@/lib/roster-partition"

export const metadata = { title: "Citación" }

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function AthleteRosterDetailPage({ params }: PageProps) {
  const { id } = await params

  let rosterData
  try {
    rosterData = await getMyRosterById(id)
  } catch {
    notFound()
  }

  type RosterInfo = {
    id: string
    name: string
    match_date: string
    opponent: string | null
    venue: string | null
    notes: string | null
    competitions: { id: string; name: string; type: string; status: string } | null
    matches: { id: string; home_score: number | null; away_score: number | null; status: string; is_home: boolean }[] | null
  }

  // Supabase puede entregar la relación como objeto o como lista, según la consulta.
  const rostersData = rosterData.rosters as unknown
  const roster: RosterInfo | null = Array.isArray(rostersData)
    ? (rostersData[0] as RosterInfo | undefined) ?? null
    : (rostersData as RosterInfo | null)

  if (!roster) notFound()

  const [today, vocab] = await Promise.all([getClubTimeZone().then(todayYmd), getClubVocab()])
  const answer = callUpAnswer(rosterData.status)

  // El marcador en vivo de la nómina manda; si no hay, el del partido.
  const live = parseLiveScore(roster.notes)
  const match = roster.matches?.[0]
  const home = live?.home ?? match?.home_score
  const away = live?.away ?? match?.away_score

  return (
    <Page>
      <PageHeader
        back={{ href: "/dashboard/athlete/rosters", label: "Citaciones" }}
        title={roster.name}
        status={roster.match_date === today && <Badge>Hoy</Badge>}
      />

      {roster.match_date >= today && (
        <p className="text-muted-foreground">Preséntate 30 minutos antes del partido. Trae tu equipamiento completo.</p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Partido">
          <DataList
            items={[
              { label: "Fecha", value: longDate(roster.match_date) },
              !!roster.opponent && { label: "Rival", value: roster.opponent },
              !!roster.venue && { label: "Lugar", value: roster.venue },
              !!roster.competitions && { label: vocab.competition, value: competitionName(roster.competitions) },
              (home != null || away != null) && { label: "Resultado", value: `Local ${home ?? "—"}, visita ${away ?? "—"}` },
            ]}
          />
        </Panel>

        <Panel title="Tu citación">
          <DataList
            items={[
              { label: "Rol", value: `${isRosterTitular(rosterData.is_starter) ? "Titular" : "Suplente"}${rosterData.is_captain ? " y capitán" : ""}` },
              rosterData.number != null && { label: "Número", value: rosterData.number },
              !!rosterData.position && { label: "Posición", value: rosterData.position },
              !!answer && { label: "Estado", value: <Badge variant="warning">{answer}</Badge> },
            ]}
          />
        </Panel>
      </div>
    </Page>
  )
}
