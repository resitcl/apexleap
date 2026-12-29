export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { DateRow } from "@/components/athlete/DateRow"
import { callUpAnswer, callUpRole, competitionName } from "@/components/athlete/call-up"
import { parseLiveScore } from "@/components/rosters/live-score"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Callout, EmptyState, Page, Panel } from "@/components/ui/page-kit"
import { getMyRosters } from "@/lib/actions/athlete-enrollment"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"

export const metadata = { title: "Citaciones" }

type CallUp = Awaited<ReturnType<typeof getMyRosters>>[number]

const MAX_PAST = 20

export default async function AthleteRostersPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const [today, loaded] = await Promise.all([getClubTimeZone().then(todayYmd), getMyRosters().catch(() => null)])
  const rosters = loaded ?? []

  // Vienen de la más nueva a la más antigua: las que faltan parten por la más cercana.
  const groups = [
    { title: "Próximas", rows: rosters.filter((r) => r.rosters!.match_date >= today).reverse() },
    { title: "Pasadas", rows: rosters.filter((r) => r.rosters!.match_date < today).slice(0, MAX_PAST) },
  ]

  return (
    <Page>
      <PageHeader title="Partidos" />

      {!loaded && <Callout tone="danger">No pudimos cargar tus citaciones. Recarga la página para intentarlo de nuevo.</Callout>}

      {loaded && rosters.length === 0 && (
        <EmptyState title="Todavía no tienes citaciones" description="Cuando te citen a un partido, verás aquí el día, el rival y tu puesto." />
      )}

      {groups.map(({ title, rows }) => rows.length > 0 && (
        <Panel key={title} flush title={title}>
          <ul>{rows.map((r) => <CallUpRow key={r.id} callUp={r} today={today} />)}</ul>
        </Panel>
      ))}
    </Page>
  )
}

function CallUpRow({ callUp, today }: { callUp: CallUp; today: string }) {
  const roster = callUp.rosters!
  const score = parseLiveScore(roster.notes)
  const answer = callUpAnswer(callUp.status)
  const live = score?.status === "live"

  return (
    <DateRow
      href={`/dashboard/athlete/rosters/${roster.id}`}
      date={roster.match_date}
      title={roster.name}
      detail={
        <>
          {[roster.opponent && `Contra ${roster.opponent}`, roster.competitions && competitionName(roster.competitions)].filter(Boolean).join(", ")}
          <span className="block">{callUpRole(callUp)}</span>
        </>
      }
      aside={
        <span className="flex flex-col items-end gap-1">
          {live ? <Badge variant="info">En juego</Badge> : roster.match_date === today && <Badge>Hoy</Badge>}
          {score && score.status !== "upcoming" && <span className="font-semibold text-foreground">{score.home}–{score.away}</span>}
          {answer && <Badge variant="warning">{answer}</Badge>}
        </span>
      }
    />
  )
}
