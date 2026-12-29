export const dynamic = "force-dynamic"

import { cache } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import { MatchStatsEditor, type MatchEvent } from "@/components/competitions/MatchStatsEditor"
import { MatchPageActions } from "@/components/matches/MatchActions"
import { MatchRosterPanel, type MatchRosterData } from "@/components/matches/MatchRosterPanel"
import { PlayerStatsTable } from "@/components/matches/PlayerStatsTable"
import { clock, longDate, matchOutcome, matchScore } from "@/components/matches/match-info"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { DataList, Page, Panel } from "@/components/ui/page-kit"
import { getClubId, getClubMembershipRole, getClubVocab, isClubStaffRole, resolveCurrentAthleteIdInClub } from "@/lib/actions/club-context"
import { getMatchEvents } from "@/lib/actions/matches"
import { getClubSettings } from "@/lib/actions/settings"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { createAdminClient } from "@/lib/supabase/admin"

/** El rival, para la cabecera y para la pestaña del navegador. */
const rival = (match: { opponent?: string | null }) => `vs. ${match.opponent ?? "rival por definir"}`

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const data = await loadMatch((await params).id).catch(() => null)
  return { title: data ? rival(data.match) : "Partido" }
}

const loadMatch = cache(async (id: string) => {
  const clubId = await getClubId()
  const admin = createAdminClient()

  const { data: match } = await admin
    .from("matches")
    .select("*, competitions(id, name, type, sport)")
    .eq("id", id)
    .eq("club_id", clubId)
    .single()
  if (!match) return null

  const [role, viewerAthleteId] = await Promise.all([getClubMembershipRole(), resolveCurrentAthleteIdInClub()])

  let roster: MatchRosterData | null = null
  if (match.roster_id) {
    const { data } = await admin
      .from("rosters")
      .select(
        "id, name, match_date, opponent, venue, roster_athletes(id, number, position, is_captain, is_starter, status, athletes(id, name))"
      )
      .eq("id", match.roster_id as string)
      .single()
    roster = data as MatchRosterData | null
  }

  const [events, athletes, settings] = await Promise.allSettled([
    getMatchEvents(id),
    admin.from("athletes").select("id, name").eq("club_id", clubId).eq("status", "active").order("name"),
    getClubSettings(),
  ])

  return {
    match,
    competition: match.competitions as { id: string; name: string } | null,
    isStaff: isClubStaffRole(role),
    viewerAthleteId,
    roster,
    events: (events.status === "fulfilled" ? events.value : []) as unknown as (MatchEvent & { athletes: { name: string } | null })[],
    athletes: (athletes.status === "fulfilled" ? athletes.value.data ?? [] : []) as { id: string; name: string }[],
    sport: settings.status === "fulfilled" ? (settings.value as { sport_type?: string | null })?.sport_type ?? null : null,
  }
})

/** Suma lo anotado a cada persona. Lo que no tiene persona es del equipo. */
function statsByPerson(events: (MatchEvent & { athletes: { name: string } | null })[]) {
  const rows = new Map<string, { id: string; name: string; stats: Record<string, number> }>()
  for (const ev of events) {
    const id = ev.athlete_id ?? "team"
    const row = rows.get(id) ?? { id, name: ev.athletes?.name ?? "Equipo", stats: {} }
    row.stats[ev.event_type] = (row.stats[ev.event_type] ?? 0) + Number(ev.event_value)
    rows.set(id, row)
  }
  return [...rows.values()]
}

export default async function MatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { userId } = await auth()
  if (!userId) notFound()

  const data = await loadMatch(id).catch(() => null)
  if (!data) notFound()

  const { match, competition, isStaff, roster } = data
  const [vocab, today] = await Promise.all([getClubVocab(), getClubTimeZone().then(todayYmd)])
  const score = matchScore(match)
  const outcome = matchOutcome(match, today)
  const stats = statsByPerson(data.events)
  const calledIds = (roster?.roster_athletes ?? []).flatMap((p) => p.athletes?.id ?? [])

  return (
    <Page>
      <PageHeader
        back={{ href: isStaff ? "/dashboard/matches" : "/dashboard/athlete/matches", label: "Partidos" }}
        title={rival(match)}
        status={
          <>
            {score && <span className="text-2xl font-semibold tabular-nums">{score.ours}–{score.theirs}</span>}
            <Badge variant={outcome.variant}>{outcome.label}</Badge>
          </>
        }
        actions={isStaff && (
          <MatchStatsEditor
            match={match}
            competitionId={match.competition_id ?? null}
            sport={data.sport}
            athletes={data.athletes}
            calledIds={calledIds}
            initialEvents={data.events}
          />
        )}
        more={isStaff && <MatchPageActions match={match} />}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <MatchRosterPanel
          match={match}
          competition={competition}
          roster={roster}
          isStaff={isStaff}
          viewerAthleteId={data.viewerAthleteId}
          vocab={vocab}
          className="max-lg:order-2"
        />
        <Panel title="Datos del partido">
          <DataList
            items={[
              { label: "Fecha", value: longDate(match.match_date, true) },
              !!match.match_time && { label: "Hora", value: clock(match.match_time) },
              { label: "Jugamos de", value: match.is_home ? "Local" : "Visita" },
              !!match.location && { label: "Lugar", value: match.location },
              {
                label: vocab.competition,
                value: competition
                  ? <Link href={`/dashboard/competitions/${competition.id}`} className="text-primary hover:underline">{competition.name}</Link>
                  : "Amistoso",
              },
            ]}
          />
          {match.notes && <p className="mt-4 border-t border-row pt-4 whitespace-pre-line text-muted-foreground">{match.notes}</p>}
        </Panel>
      </div>

      {stats.length > 0 ? (
        <Panel title="Estadísticas" flush><PlayerStatsTable rows={stats} athleteLabel={vocab.athlete} /></Panel>
      ) : isStaff && (match.status === "finished" || match.match_date < today) && (
        <Panel title="Estadísticas">
          <p className="text-muted-foreground">Todavía no hay estadísticas. Anótalas con «Marcador y estadísticas».</p>
        </Panel>
      )}
    </Page>
  )
}
