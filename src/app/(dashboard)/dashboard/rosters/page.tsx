export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { NewRosterButton } from "@/components/rosters/RosterForm"
import { RosterItem } from "@/components/rosters/RosterItem"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, EmptyState, Page, RowList } from "@/components/ui/page-kit"
import { getClubMembershipRole, getClubVocab, isClubStaffRole } from "@/lib/actions/club-context"
import { getCompetitions } from "@/lib/actions/competitions"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getRostersHub } from "@/lib/actions/rosters"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { vocabTitle } from "@/lib/page-title"

export const generateMetadata = () => vocabTitle((v) => v.rosters)

export default async function RostersPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const [vocab, today, isStaff, rosters] = await Promise.all([
    getClubVocab(),
    getClubTimeZone().then(todayYmd),
    getClubMembershipRole().then(isClubStaffRole).catch(() => false),
    getRostersHub().catch(() => null),
  ])
  const competitions = isStaff
    ? await getCompetitions({ limit: 80 }).then((r) => r.competitions.map((c) => ({ id: c.id, name: c.name }))).catch(() => [])
    : []

  const noun = vocab.rosters.toLowerCase()
  const newButton = isStaff && <NewRosterButton today={today} vocab={vocab} competitions={competitions} />

  return (
    <Page>
      <PageHeader
        title={isStaff && vocab.isTeamSport ? undefined : vocab.rosters}
        actions={newButton}
      />

      {!rosters && <Callout tone="danger">No se pudieron cargar las {noun}. Recarga la página para intentarlo de nuevo.</Callout>}

      {rosters?.length === 0 && (
        <EmptyState
          title={`No hay ${noun} próximas`}
          description={!isStaff
            ? "Cuando el club publique una, la verás aquí."
            : vocab.isTeamSport
              ? "Se crea sola al anotar un partido. También puedes crearla aparte y citar después."
              : "Crea la primera y después cita a quienes van a participar."}
          action={newButton}
        />
      )}

      {!!rosters?.length && (
        <>
          <RowList>
            {rosters.map(({ athletes, competition, ...roster }) => (
              <RosterItem key={roster.id} roster={roster} people={athletes} today={today} competition={competition} isStaff={isStaff} vocab={vocab} />
            ))}
          </RowList>
          <p className="text-xs text-muted-foreground">Las de hace más de una semana están en el detalle de cada partido.</p>
        </>
      )}
    </Page>
  )
}
