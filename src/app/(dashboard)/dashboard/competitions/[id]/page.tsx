export const dynamic = "force-dynamic"

import type { ReactNode } from "react"
import { notFound } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import { CompetitionActions } from "@/components/competitions/CompetitionActions"
import { competitionStatus, competitionType, dateRange } from "@/components/competitions/labels"
import { MatchRow } from "@/components/matches/MatchRow"
import { NewMatchButton } from "@/components/matches/NewMatchButton"
import { PlayerStatsTable } from "@/components/matches/PlayerStatsTable"
import { matchScore } from "@/components/matches/match-info"
import { NewRosterButton } from "@/components/rosters/RosterForm"
import { RosterItem } from "@/components/rosters/RosterItem"
import type { RosterPerson } from "@/components/rosters/RosterPeople"
import { parseLiveScore } from "@/components/rosters/live-score"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { DataList, Page, Panel } from "@/components/ui/page-kit"
import { getClubId, getClubMembershipRole, getClubVocab, isClubStaffRole } from "@/lib/actions/club-context"
import { getMatches, getPlayerStatsForCompetition } from "@/lib/actions/matches"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { recordTitle } from "@/lib/page-title"
import { createAdminClient } from "@/lib/supabase/admin"
import { competitionWords } from "@/lib/sport-vocab"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return recordTitle("competitions", (await params).id, "Campeonato")
}

/** «3 ganados, 1 empatado, 2 perdidos», de los finalizados con marcador. */
function record(matches: Awaited<ReturnType<typeof getMatches>>) {
  const scores = matches.filter((m) => m.status === "finished").flatMap((m) => matchScore(m) ?? [])
  const count = (test: (ours: number, theirs: number) => boolean) => scores.filter((s) => test(s.ours, s.theirs)).length
  const parts: [number, string][] = [
    [count((a, b) => a > b), "ganado"],
    [count((a, b) => a === b), "empatado"],
    [count((a, b) => a < b), "perdido"],
  ]
  return parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`).join(", ")
}

/** Lo que dice un `Panel flush` cuando no tiene filas. */
function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 pb-4 text-muted-foreground md:px-6 md:pb-5">{children}</p>
}

export default async function CompetitionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { userId } = await auth()
  if (!userId) notFound()

  const clubId = await getClubId().catch(() => null)
  if (!clubId) notFound()

  const admin = createAdminClient()
  const { data: comp } = await admin
    .from("competitions")
    .select("*")
    .eq("id", id)
    .eq("club_id", clubId)
    .single()
  if (!comp) notFound()

  const [vocab, today, isStaff, club, rosterRows, matchRows, stats] = await Promise.all([
    getClubVocab(),
    getClubTimeZone().then(todayYmd),
    getClubMembershipRole().then(isClubStaffRole).catch(() => false),
    admin.from("clubs").select("name").eq("id", clubId).single(),
    admin
      .from("rosters")
      .select("*, roster_athletes(id, athletes(id, name), number, position, is_captain, is_starter, status)")
      .eq("competition_id", id)
      .order("match_date", { ascending: false }),
    getMatches(id).catch(() => null),
    getPlayerStatsForCompetition(id).catch(() => []),
  ])
  const clubName = club.data?.name ?? "Local"
  const rosters = rosterRows.data ?? []
  const matches = matchRows ?? []
  const playerStats = stats.filter((p) => Object.keys(p.stats).length > 0)
  const status = competitionStatus(comp.status)
  const showMatches = vocab.isTeamSport || matches.length > 0

  const newRoster = (
    <NewRosterButton
      today={today}
      vocab={vocab}
      competitionId={id}
      matches={matches
        .filter((m) => !m.roster_id)
        .map((m) => ({ id: m.id, opponent: m.opponent, match_date: m.match_date, match_time: m.match_time, location: m.location }))}
      variant={vocab.isTeamSport ? "outline" : undefined}
    />
  )
  const words = competitionWords(vocab)
  const newMatch = <NewMatchButton today={today} vocab={vocab} competitionId={id} variant={vocab.isTeamSport ? undefined : "outline"} />

  return (
    <Page>
      <PageHeader
        back={{ href: "/dashboard/competitions", label: vocab.competitions }}
        title={comp.name}
        status={<Badge variant={status.variant}>{status.label}</Badge>}
        actions={isStaff && (vocab.isTeamSport ? newMatch : newRoster)}
        more={isStaff && (
          <>
            {vocab.isTeamSport ? newRoster : newMatch}
            <CompetitionActions competition={comp} vocab={vocab} />
          </>
        )}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-6 max-lg:order-2">
          {showMatches && (
            <Panel title="Partidos" flush aside={<span className="text-muted-foreground">{record(matches)}</span>}>
              {matches.length > 0
                ? <ul>{matches.map((m) => <MatchRow key={m.id} match={m} today={today} isStaff={isStaff} />)}</ul>
                : <Empty>{matchRows ? `Todavía no hay partidos en ${words.this}.` : "No se pudieron cargar los partidos. Recarga la página para intentarlo de nuevo."}</Empty>}
            </Panel>
          )}

          <Panel title={vocab.rosters} flush>
            {rosters.length > 0 ? (
              <ul>
                {rosters.map(({ roster_athletes, notes, ...roster }) => {
                  const matchId = matches.find((m) => m.roster_id === roster.id)?.id ?? null
                  return (
                    <RosterItem
                      key={roster.id}
                      roster={{ ...roster, linked_match_id: matchId }}
                      people={(roster_athletes ?? []) as RosterPerson[]}
                      today={today}
                      competition={comp}
                      live={{ competitionId: id, clubName, score: parseLiveScore(notes) }}
                      // Las de un partido se ven completas en él.
                      showPeople={!matchId}
                      isStaff={isStaff}
                      vocab={vocab}
                      className="border-t"
                    />
                  )
                })}
              </ul>
            ) : (
              <Empty>
                {rosterRows.error
                  ? `No se pudieron cargar las ${vocab.rosters.toLowerCase()}. Recarga la página para intentarlo de nuevo.`
                  : `Todavía no hay ${vocab.rosters.toLowerCase()} en ${words.this}.`}
              </Empty>
            )}
          </Panel>
        </div>

        <Panel title="Datos">
          <DataList
            items={[
              !!competitionType(comp.type) && { label: "Tipo", value: competitionType(comp.type) },
              { label: "Fechas", value: dateRange(comp.start_date, comp.end_date) },
              !!comp.location && { label: "Lugar", value: comp.location },
              !!comp.sport && { label: "Deporte", value: comp.sport },
            ]}
          />
          {comp.description && <p className="mt-4 border-t border-row pt-4 whitespace-pre-line text-muted-foreground">{comp.description}</p>}
        </Panel>
      </div>

      {playerStats.length > 0 && (
        <Panel title="Estadísticas" flush>
          <PlayerStatsTable rows={playerStats.map((p) => ({ id: p.athlete_id, name: p.name, stats: p.stats }))} athleteLabel={vocab.athlete} />
        </Panel>
      )}
    </Page>
  )
}
