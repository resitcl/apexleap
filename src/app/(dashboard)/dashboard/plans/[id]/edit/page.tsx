export const dynamic = "force-dynamic"

import { notFound } from "next/navigation"
import { PlanForm } from "@/components/plans/PlanForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPlanById } from "@/lib/actions/plans"

export const metadata = { title: "Editar plan" }

interface PageProps {
  params: Promise<{ id: string }>
}

/**
 * Edición de un plan. El detalle del plan enlaza aquí desde siempre, pero la única página de
 * edición vivía en la ruta vieja `/plans/[id]/edit` (sin control de rol), así que el botón
 * "Editar" terminaba en un 404.
 */
export default async function EditPlanPage({ params }: PageProps) {
  await requireClubCapabilityPage('finances')
  const { id } = await params

  let plan
  try {
    plan = await getPlanById(id)
  } catch {
    notFound()
  }
  const vocab = await getClubVocab()

  return (
    <Page>
      <PageHeader back={{ href: `/dashboard/plans/${id}`, label: plan.name }} title="Editar plan" />
      <PlanForm
        planId={id}
        people={vocab.athletes.toLowerCase()}
        defaultValues={{
          name: plan.name,
          description: plan.description ?? '',
          price: Number(plan.price),
          enrollment_fee: Number(plan.enrollment_fee),
          billing_cycle: plan.billing_cycle as 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'single',
          session_limit: plan.session_limit,
          multi_sede: plan.multi_sede,
          content_level: plan.content_level ?? '',
          grace_period_days: plan.grace_period_days,
          is_visible: plan.is_visible,
          is_active: plan.is_active,
        }}
      />
    </Page>
  )
}
