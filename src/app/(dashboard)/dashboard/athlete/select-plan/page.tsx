export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import {
  getVisiblePlans,
  getMySubscriptionStatus,
  getAthleteFinancialAccessState,
} from "@/lib/actions/athlete-enrollment"
import { PlanSelectionClient } from "@/components/athlete/PlanSelectionClient"
import { PageHeader } from "@/components/shell/PageHeader"
import { EmptyState, Page } from "@/components/ui/page-kit"

export const metadata = { title: "Elige tu plan" }

export default async function SelectPlanPage() {
  // Si ya tiene suscripción activa y no está en bloqueo por mora, volver al portal.
  // El redirect va FUERA del try: `redirect()` funciona lanzando una excepción de control y el
  // catch se la tragaba, así que un alumno al día podía quedarse aquí y re-inscribirse.
  let alreadyEnrolled = false
  try {
    const status = await getMySubscriptionStatus()
    const financial = await getAthleteFinancialAccessState()
    alreadyEnrolled = status.hasActiveSubscription && !financial.delinquency.hardBlocked
  } catch { /* continue — nuevo usuario sin perfil atleta */ }
  if (alreadyEnrolled) redirect("/dashboard/athlete")

  let plans: Awaited<ReturnType<typeof getVisiblePlans>> = []
  try {
    plans = await getVisiblePlans()
  } catch { /* silent */ }

  return (
    <Page>
      <PageHeader back={{ href: "/dashboard/athlete/subscription", label: "Mi plan" }} title="Elige tu plan" />
      {plans.length === 0
        ? <EmptyState title="No hay planes disponibles" description="Contacta al administrador del club para inscribirte." />
        : <PlanSelectionClient plans={plans} />}
    </Page>
  )
}
