import Link from "next/link"
import { notFound } from "next/navigation"
import { Pencil } from "lucide-react"
import { planStatus } from "@/components/plans/status"
import { subscriptionStatusOn } from "@/components/subscriptions/status"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataList, Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPlanById } from "@/lib/actions/plans"
import { cycleUnit, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, formatMoney } from "@/lib/format"
import { recordTitle } from "@/lib/page-title"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return recordTitle("plans", (await params).id, "Plan")
}

const CONTENT_LEVELS: Record<string, string> = { basic: "Básico", intermediate: "Intermedio", pro: "Pro" }

/** Cuántas personas se muestran aquí. El resto está en la lista de suscripciones, que tiene buscador. */
const SHOWN = 10

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function PlanDetailPage({ params }: PageProps) {
  await requireClubCapabilityPage('finances')
  const { id } = await params

  let plan
  try {
    plan = await getPlanById(id)
  } catch {
    notFound()
  }
  const vocab = await getClubVocab()
  const today = todayYmd(await getClubTimeZone())

  const subscriptions = (plan.subscriptions ?? []) as Array<{
    id: string; status: string; athlete_id: string;
    start_date: string; end_date: string | null;
    athletes: { id: string; name: string } | null
  }>
  const activeSubs = subscriptions.filter((s) => s.status === 'active')
  const current = [...activeSubs, ...subscriptions.filter((s) => s.status === 'paused' || s.status === 'pending_payment')]

  const single = plan.billing_cycle === 'single'
  const cycle = cycleUnit(plan.billing_cycle)
  const enrollment = Number(plan.enrollment_fee) > 0 && `matrícula de ${formatMoney(plan.enrollment_fee)}`
  const status = planStatus(plan)
  const people = vocab.athletes.toLowerCase()
  const date = (ymd: string) => formatDay(ymd, { day: "numeric", month: "short", year: "numeric" })
  const history = `/dashboard/subscriptions?planId=${id}`

  return (
    <Page>
      <PageHeader
        back={{ href: "/dashboard/plans", label: "Planes" }}
        title={plan.name}
        status={<Badge variant={status.variant}>{status.label}</Badge>}
        description={plan.description || undefined}
        actions={<Button asChild><Link href={`/dashboard/plans/${id}/edit`}><Pencil />Editar</Link></Button>}
      />

      <StatStrip
        stats={[
          { label: "Precio", value: formatMoney(plan.price), hint: [single ? "pago único" : `cada ${cycle}`, enrollment].filter(Boolean).join(", más ") },
          { label: `${vocab.athletes} con el plan`, value: activeSubs.length },
          { label: single ? "Ingreso estimado" : `Ingreso estimado por ${cycle}`, value: formatMoney(activeSubs.length * Number(plan.price)) },
        ]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          title={vocab.athletes}
          flush
          aside={subscriptions.length > 0 && (
            <Link href={history} className="font-medium text-muted-foreground hover:text-foreground max-md:py-3">
              {current.length > SHOWN ? `Ver los ${current.length}` : "Ver en Suscripciones"}
            </Link>
          )}
        >
          {current.length === 0 ? (
            <p className="border-t border-row px-5 py-10 text-center text-muted-foreground">Ahora nadie tiene este plan.</p>
          ) : (
            <ul>
              {current.slice(0, SHOWN).map((sub) => {
                const name = sub.athletes?.name ?? "Sin nombre"
                const badge = subscriptionStatusOn(today, sub.status, sub.end_date)
                return (
                  <li key={sub.id} className="border-t border-row">
                    <Link
                      href={`/dashboard/athletes/${sub.athletes?.id ?? sub.athlete_id}`}
                      className="group flex items-center gap-3 px-5 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-6"
                    >
                      <PersonAvatar name={name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium group-hover:underline">{name}</span>
                        <span className="block truncate text-muted-foreground">
                          Desde el {date(sub.start_date)}{sub.end_date && `, hasta el ${date(sub.end_date)}`}
                        </span>
                      </span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Condiciones">
          <DataList
            items={[
              { label: "Clases", value: plan.session_limit ? `${plan.session_limit} por ${single ? "plan" : cycle}` : "Sin límite" },
              { label: "Sedes", value: plan.multi_sede ? "Todas" : "Solo una" },
              { label: "Días de gracia", value: plan.grace_period_days },
              !!plan.content_level && { label: "Nivel de contenido", value: CONTENT_LEVELS[plan.content_level] ?? plan.content_level },
              { label: "En el portal", value: plan.is_active && plan.is_visible ? `Tus ${people} pueden elegirlo` : "No se ofrece" },
            ]}
          />
        </Panel>
      </div>
    </Page>
  )
}
