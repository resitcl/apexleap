export const dynamic = "force-dynamic"

import Link from "next/link"
import { Plus } from "lucide-react"
import { PlanActions } from "@/components/plans/PlanActions"
import { planStatus } from "@/components/plans/status"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Callout, EmptyState, Page } from "@/components/ui/page-kit"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPlans } from "@/lib/actions/plans"
import { formatMoney, formatPlanPrice, plural } from "@/lib/format"

export const metadata = { title: "Planes" }

export default async function PlansPage() {
  await requireClubCapabilityPage('finances')
  const [plans, vocab] = await Promise.all([getPlans().catch(() => null), getClubVocab()])
  const people = vocab.athletes.toLowerCase()
  const count = (n: number) => plural(n, vocab.athlete.toLowerCase(), people)
  const create = <Button asChild><Link href="/dashboard/plans/new"><Plus />Nuevo plan</Link></Button>

  return (
    <Page>
      <PageHeader actions={create} />

      {!plans ? (
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href="/dashboard/plans">Reintentar</Link></Button>}>
          No pudimos cargar los planes.
        </Callout>
      ) : plans.length === 0 ? (
        <EmptyState
          title="Crea tu primer plan"
          description={`Con un plan defines cuánto y cada cuánto pagan tus ${people}.`}
          action={create}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader className="max-lg:hidden">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Plan</TableHead>
                <TableHead>Precio</TableHead>
                <TableHead>Matrícula</TableHead>
                <TableHead>{vocab.athletes}</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((plan) => {
                const subs = (plan.subscriptions ?? []) as { status: string }[]
                const active = subs.filter((s) => s.status === 'active').length
                const status = planStatus(plan)
                const price = formatPlanPrice(plan.price, plan.billing_cycle)
                return (
                  <TableRow key={plan.id}>
                    <TableCell className="w-full max-w-0 p-0">
                      <Link
                        href={`/dashboard/plans/${plan.id}`}
                        className="group/plan block py-2.5 pr-3 pl-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:pl-5"
                      >
                        <span className="block truncate font-medium group-hover/plan:underline">{plan.name}</span>
                        {/* Lo que en computador va en columnas. */}
                        <span className="flex items-center gap-2 lg:hidden">
                          {status.variant !== "success" && <Badge variant={status.variant} className="md:hidden">{status.label}</Badge>}
                          <span className="truncate text-muted-foreground">{price} · {count(active)}</span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="tabular-nums max-lg:hidden">{price}</TableCell>
                    <TableCell className="text-muted-foreground tabular-nums max-lg:hidden">
                      {Number(plan.enrollment_fee) > 0 ? formatMoney(plan.enrollment_fee) : <span className="text-subtle-foreground">Sin matrícula</span>}
                    </TableCell>
                    <TableCell className="tabular-nums max-lg:hidden">
                      <Link
                        href={`/dashboard/subscriptions?status=active&planId=${plan.id}`}
                        aria-label={`Ver ${count(active)} con ${plan.name}`}
                        className="hover:underline"
                      >
                        {active}
                      </Link>
                    </TableCell>
                    <TableCell className="max-md:hidden"><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                    <TableCell className="py-1 pr-2 pl-0 md:pr-3"><PlanActions id={plan.id} name={plan.name} used={subs.length > 0} /></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </Page>
  )
}
