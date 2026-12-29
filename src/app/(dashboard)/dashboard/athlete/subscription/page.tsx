export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import Link from "next/link"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMySubscriptionStatus } from "@/lib/actions/athlete-enrollment"
import { CYCLE_LABELS, todayYmd, type BillingCycle } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, formatPlanPrice } from "@/lib/format"
import { NoProfile } from "@/components/athlete/NoProfile"
import { PageHeader } from "@/components/shell/PageHeader"
import { subscriptionStatusOn } from "@/components/subscriptions/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataList, EmptyState, Page, Panel } from "@/components/ui/page-kit"

export const metadata = { title: "Mi plan" }

const longDate = (ymd: string) => formatDay(ymd, { day: "numeric", month: "long", year: "numeric" })

export default async function AthleteSubscriptionPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const subStatus = await getMySubscriptionStatus()
  if (!subStatus.hasAthleteProfile) return <NoProfile />

  if (!subStatus.hasActiveSubscription || !subStatus.subscription) {
    return (
      <Page>
        <PageHeader />
        <EmptyState
          title="No tienes un plan activo"
          description="Elige uno para acceder a los entrenamientos de tu club."
          action={<Button asChild><Link href="/dashboard/athlete/select-plan">Elegir un plan</Link></Button>}
        />
      </Page>
    )
  }

  const sub = subStatus.subscription
  const plan = sub.plans as unknown as { id: string; name: string; price: number; billing_cycle: string } | null
  const status = subscriptionStatusOn(todayYmd(await getClubTimeZone()), sub.status, sub.end_date)

  return (
    <Page>
      <PageHeader />
      <Panel title={plan?.name ?? "Plan personal"} aside={<Badge variant={status.variant}>{status.label}</Badge>} className="max-w-2xl">
        <DataList
          items={[
            !!plan && { label: "Precio", value: formatPlanPrice(plan.price, plan.billing_cycle) },
            !!plan && { label: "Ciclo de pago", value: CYCLE_LABELS[plan.billing_cycle as BillingCycle] ?? "—" },
            { label: "Inicio", value: sub.start_date ? longDate(sub.start_date) : "—" },
            { label: "Vencimiento", value: sub.end_date ? longDate(sub.end_date) : "Sin vencimiento" },
          ]}
        />
      </Panel>
    </Page>
  )
}
