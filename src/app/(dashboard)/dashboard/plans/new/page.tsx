export const dynamic = "force-dynamic"

import { PlanForm } from "@/components/plans/PlanForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"

export const metadata = { title: "Nuevo plan" }

export default async function NewPlanPage() {
  await requireClubCapabilityPage('finances')
  const vocab = await getClubVocab()

  return (
    <Page>
      <PageHeader back={{ href: "/dashboard/plans", label: "Planes" }} title="Nuevo plan" />
      <PlanForm people={vocab.athletes.toLowerCase()} />
    </Page>
  )
}
