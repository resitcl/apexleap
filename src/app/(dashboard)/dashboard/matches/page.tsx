export const dynamic = "force-dynamic"

import { NewMatchButton } from "@/components/matches/NewMatchButton"
import { MatchRow } from "@/components/matches/MatchRow"
import { SeasonImportDialog } from "@/components/competitions/SeasonImportDialog"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, EmptyState, Page } from "@/components/ui/page-kit"
import { getClubMembershipRole, getClubVocab, isClubAdminRole, isClubStaffRole } from "@/lib/actions/club-context"
import { getAllMatches } from "@/lib/actions/matches"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"

export const metadata = { title: "Partidos" }

export default async function MatchesPage() {
  const [vocab, today] = await Promise.all([getClubVocab(), getClubTimeZone().then(todayYmd)])
  let matches: Awaited<ReturnType<typeof getAllMatches>> = []
  let failed = false
  let isStaff = false
  let isAdmin = false

  try {
    const role = await getClubMembershipRole()
    isStaff = isClubStaffRole(role)
    isAdmin = isClubAdminRole(role)
    matches = await getAllMatches()
  } catch {
    failed = true
  }

  // Vienen del más antiguo al más nuevo: lo próximo primero, y lo ya jugado al revés.
  const isPast = (m: (typeof matches)[number]) => m.status === "finished" || (m.status !== "in_progress" && m.match_date < today)
  const groups = [
    { title: "Por jugar", rows: matches.filter((m) => !isPast(m)) },
    { title: "Jugados", rows: matches.filter(isPast).reverse() },
  ]

  return (
    <Page>
      <PageHeader
        title={isStaff && vocab.isTeamSport ? undefined : "Partidos"}
        actions={isStaff && <NewMatchButton today={today} vocab={vocab} />}
        more={isAdmin && <SeasonImportDialog vocab={vocab} />}
      />

      {failed && <Callout tone="danger">No se pudieron cargar los partidos. Recarga la página para intentarlo de nuevo.</Callout>}

      {!failed && matches.length === 0 && (
        <EmptyState
          title="Todavía no hay partidos"
          description={isStaff ? `Usa «Nuevo partido» para anotar un amistoso o uno de ${vocab.competition.toLowerCase()} y citar al equipo.` : "Cuando el club anote uno, lo verás aquí."}
        />
      )}

      {matches.length > 0 && (
        <div className="overflow-hidden rounded-xl border bg-card">
          {groups.map(({ title, rows }) => rows.length > 0 && (
            <section key={title} className="border-row not-first:border-t">
              <h2 className="px-4 pt-3 pb-2 text-xs font-medium text-muted-foreground md:px-5">{title}</h2>
              <ul>
                {rows.map((m) => (
                  <MatchRow
                    key={m.id}
                    match={m}
                    today={today}
                    competition={(m.competitions as { name: string } | null)?.name ?? "Amistoso"}
                    isStaff={isStaff}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
