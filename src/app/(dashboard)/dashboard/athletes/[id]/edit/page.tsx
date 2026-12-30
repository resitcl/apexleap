import { notFound } from "next/navigation"
import { AthleteForm } from "@/components/athletes/AthleteForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getAthleteById } from "@/lib/actions/athletes"
import { getCategories } from "@/lib/actions/categories"
import { getClubSportType, getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"

export const metadata = { title: "Editar datos" }

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EditAthletePage({ params }: PageProps) {
  await requireClubStaffPage()
  const { id } = await params

  let athlete
  try {
    athlete = await getAthleteById(id)
  } catch {
    notFound()
  }

  const [categories, sportType, vocab] = await Promise.all([
    getCategories(true).catch(() => []),
    getClubSportType().catch(() => null),
    getClubVocab(),
  ])

  return (
    <Page>
      <PageHeader back={{ href: `/dashboard/athletes/${id}`, label: athlete.name }} title="Editar datos" />
      <AthleteForm
        athleteId={id}
        categories={categories}
        sportType={sportType}
        person={vocab.athlete.toLowerCase()}
        defaultTechnicalMeta={(athlete as { technical_meta?: Record<string, unknown> }).technical_meta ?? {}}
        defaultValues={{
          name: athlete.name,
          email: athlete.email ?? '',
          phone: athlete.phone ?? '',
          document_number: athlete.document_number ?? '',
          birth_date: athlete.birth_date ?? '',
          emergency_contact: athlete.emergency_contact ?? '',
          emergency_phone: athlete.emergency_phone ?? '',
          notes: athlete.notes ?? '',
          health_status: athlete.health_status as 'healthy' | 'injured' | 'observation',
          status: athlete.status as 'active' | 'inactive' | 'suspended',
          jersey_number: (athlete as { jersey_number?: number | null }).jersey_number ?? null,
          category: (athlete as { category?: string }).category ?? 'General',
          category_id: (athlete as { category_id?: string | null }).category_id ?? null,
        }}
      />
    </Page>
  )
}
