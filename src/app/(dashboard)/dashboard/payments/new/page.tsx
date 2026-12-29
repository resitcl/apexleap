export const dynamic = "force-dynamic"

import { NewPaymentForm } from "@/components/payments/NewPaymentForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getAthleteNames } from "@/lib/actions/athletes"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPlans } from "@/lib/actions/plans"

export const metadata = { title: "Registrar pago" }

interface Props { searchParams: Promise<{ athleteId?: string }> }

export default async function NewPaymentPage({ searchParams }: Props) {
  await requireClubCapabilityPage('finances')
  const { athleteId } = await searchParams
  const [athletes, plans, vocab] = await Promise.all([
    getAthleteNames(),
    getPlans(),
    getClubVocab(),
  ])

  return (
    <Page>
      <PageHeader back={{ href: "/dashboard/payments", label: "Pagos" }} title="Registrar pago" />
      <NewPaymentForm
        athletes={athletes.map((a) => ({ id: a.id, name: a.name }))}
        plans={plans.filter((p) => p.is_active).map((p) => ({ id: p.id, name: p.name, price: Number(p.price), billing_cycle: p.billing_cycle }))}
        defaultAthleteId={athleteId}
        athleteLabel={vocab.athlete}
      />
    </Page>
  )
}
