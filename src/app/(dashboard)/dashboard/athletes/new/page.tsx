export const dynamic = "force-dynamic"

import { AthleteForm } from "@/components/athletes/AthleteForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getCategories } from "@/lib/actions/categories"
import { getClubSportType, getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { vocabTitle } from "@/lib/page-title"

export const generateMetadata = () => vocabTitle((v) => `Nuevo ${v.athlete.toLowerCase()}`)

export default async function NewAthletePage() {
  await requireClubStaffPage()
  const [categories, sportType, vocab] = await Promise.all([
    getCategories(true).catch(() => []),
    getClubSportType().catch(() => null),
    getClubVocab(),
  ])
  const person = vocab.athlete.toLowerCase()

  return (
    <Page>
      <PageHeader back={{ href: "/dashboard/athletes", label: vocab.athletes }} title={`Nuevo ${person}`} />
      <AthleteForm categories={categories} sportType={sportType} person={person} />
    </Page>
  )
}
