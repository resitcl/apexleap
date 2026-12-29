export const dynamic = "force-dynamic"

import { NewSeasonButton } from "@/components/seasons/NewSeasonButton"
import { SeasonsList } from "@/components/seasons/SeasonsList"
import { PageHeader } from "@/components/shell/PageHeader"
import { EmptyState, Page } from "@/components/ui/page-kit"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getSeasons } from "@/lib/actions/seasons"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { competitionWords } from "@/lib/sport-vocab"

export const metadata = { title: "Temporadas" }

export default async function SeasonsPage() {
  await requireClubStaffPage()
  const [seasons, today, vocab] = await Promise.all([getSeasons(true), getClubTimeZone().then(todayYmd), getClubVocab()])
  const words = competitionWords(vocab)
  const newButton = <NewSeasonButton year={Number(today.slice(0, 4))} />

  return (
    <Page>
      <PageHeader description={`La temporada activa se elige sola al crear ${words.a}.`} actions={newButton} />
      {seasons.length > 0 ? <SeasonsList seasons={seasons} vocab={vocab} /> : (
        <EmptyState
          title="Todavía no hay temporadas"
          description={`Sirven para separar ${words.theMany} de cada semestre.`}
          action={newButton}
        />
      )}
    </Page>
  )
}
