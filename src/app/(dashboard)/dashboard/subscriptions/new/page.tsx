export const dynamic = "force-dynamic"

import { NewSubscriptionForm } from "@/components/subscriptions/NewSubscriptionForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getAthleteNames } from "@/lib/actions/athletes"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPlans } from "@/lib/actions/plans"

export const metadata = { title: "Asignar plan" }

interface Props { searchParams: Promise<{ athleteId?: string }> }

export default async function NewSubscriptionPage({ searchParams }: Props) {
  await requireClubCapabilityPage('finances')
  const { athleteId } = await searchParams
  const [athletes, plans, vocab] = await Promise.all([
    getAthleteNames(),
    getPlans(),
    getClubVocab(),
  ])

  return (
    <Page>
      <PageHeader back={{ href: "/dashboard/subscriptions", label: "Suscripciones" }} title="Asignar plan" />
      <NewSubscriptionForm
        athletes={athletes.map((a) => ({ id: a.id, name: a.name }))}
        defaultAthleteId={athleteId}
        athleteLabel={vocab.athlete}
        plans={plans.filter((p) => p.is_active).map((p) => ({
          id: p.id,
          name: p.name,
          price: Number(p.price),
          billing_cycle: p.billing_cycle,
        }))}
      />
    </Page>
  )
}
