export const dynamic = "force-dynamic"

import Link from "next/link"
import { ClubMark } from "@/components/shell/ClubMark"
import { PageHeader } from "@/components/shell/PageHeader"
import { SaasPaymentRow } from "@/components/super-admin/SaasPaymentRow"
import { Badge } from "@/components/ui/badge"
import { EmptyState, Meter, Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getAllClubs, getSaasHistory } from "@/lib/actions/super-admin"
import { todayYmd } from "@/lib/billing-utils"
import { formatDay, formatMoney, plural } from "@/lib/format"
import { chileDay, saasMonthly, saasStatus, saasUntil } from "@/lib/saas"

export const metadata = { title: "Facturación" }

type Club = Awaited<ReturnType<typeof getAllClubs>>[number]
type Subscribed = Club & { sub: NonNullable<Club["sub"]> }

const monthly = (clubs: Subscribed[]) => clubs.reduce((sum, c) => sum + saasMonthly(c.sub), 0)
const planName = (club: Subscribed) => club.sub.saas_plans?.name ?? "Sin plan"

export default async function SuperAdminBillingPage() {
  const [clubs, history] = await Promise.all([getAllClubs(), getSaasHistory()])
  const today = todayYmd()

  const subscribed = clubs.filter((c): c is Subscribed => !!c.sub)
  const withStatus = (status: string) => subscribed.filter((c) => c.sub.status === status)
  const paying = withStatus("active")
  const late = withStatus("past_due")
  const income = monthly(paying)

  const paidThisMonth = history.filter((h) => h.status === "paid" && chileDay(h.billing_date).startsWith(today.slice(0, 7)))
  const pending = history.filter((h) => h.status === "pending")
  const total = (rows: typeof history) => formatMoney(rows.reduce((sum, h) => sum + Number(h.amount), 0))

  const plans = [...new Set(paying.map(planName))]
    .map((name) => {
      const list = paying.filter((c) => planName(c) === name)
      return { name, count: list.length, amount: monthly(list) }
    })
    .sort((a, b) => b.amount - a.amount)

  return (
    <Page>
      <PageHeader description="Lo que cada club le paga a ApexLeap" />

      {clubs.length === 0 ? (
        <EmptyState title="Todavía no hay clubes" description="Cuando haya clubes, aquí verás su plan y hasta cuándo pagaron." />
      ) : (
        <>
          <StatStrip
            stats={[
              { label: "Ingreso mensual", value: formatMoney(income), hint: `De ${plural(paying.length, "club al día", "clubes al día")}` },
              history.length > 0 && { label: "Cobrado este mes", value: total(paidThisMonth) },
              history.length > 0 && { label: "Por cobrar", value: total(pending) },
              { label: "Con pago atrasado", value: late.length, hint: late.length > 0 && `${formatMoney(monthly(late))} al mes`, tone: late.length > 0 ? "danger" : undefined },
              { label: "En prueba", value: withStatus("trialing").length },
            ]}
          />

          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader className="max-lg:hidden">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Club</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Vence</TableHead>
                  <TableHead className="pr-5 text-right">Al mes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clubs.map(({ sub, ...club }) => {
                  const plan = sub?.saas_plans?.name
                  const status = sub && saasStatus(sub.status)
                  const until = sub && saasUntil(sub)
                  const past = !!until && until < today && ["active", "trialing"].includes(sub.status)
                  // En pausa o cancelado no paga.
                  const amount = sub && !["paused", "cancelled"].includes(sub.status) ? saasMonthly(sub) : 0
                  const date = until && formatDay(until, { day: "numeric", month: "short", year: "numeric" })
                  const shortDate = until && formatDay(until, { day: "numeric", month: "short" })
                  return (
                    <TableRow key={club.id}>
                      <TableCell className="w-full max-w-0 p-0">
                        <Link
                          href={`/super-admin/clubs/${club.id}`}
                          className="group/club flex items-center gap-3 py-2.5 pr-3 pl-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:pl-5"
                        >
                          <ClubMark name={club.name} logoUrl={club.logo_url} color={club.primary_color} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium group-hover/club:underline">{club.name}</span>
                            {/* Lo que en computador va en columnas. */}
                            <span className="block truncate text-muted-foreground lg:hidden">
                              {[plan ?? "Sin plan", shortDate && (past ? `venció el ${shortDate}` : `hasta el ${shortDate}`)].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell className="max-lg:hidden">{plan ?? <span className="text-subtle-foreground">Sin plan</span>}</TableCell>
                      <TableCell className="max-lg:pr-4 max-lg:text-right">{status && <Badge variant={status.variant}>{status.label}</Badge>}</TableCell>
                      <TableCell className="tabular-nums max-lg:hidden">
                        {date && <span className={past ? "text-warning" : undefined}>{date}{past && ", ya pasó"}</span>}
                      </TableCell>
                      <TableCell className="pr-5 text-right tabular-nums max-lg:hidden">{amount > 0 && formatMoney(amount)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            {income > 0 && (
              <Panel title="Ingreso por plan">
                <ul className="space-y-4">
                  {plans.map(({ name, count, amount }) => (
                    <li key={name} className="space-y-1.5">
                      <div className="flex justify-between gap-4">
                        <span><span className="font-medium">{name}</span> <span className="text-muted-foreground">{plural(count, "club", "clubes")}</span></span>
                        <span className="tabular-nums">{formatMoney(amount)}</span>
                      </div>
                      <Meter value={(amount / income) * 100} label={`${Math.round((amount / income) * 100)} % del ingreso mensual`} />
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {history.length > 0 && (
              <Panel title="Últimos pagos" flush>
                <ul>{history.map((row) => <SaasPaymentRow key={row.id} payment={row} clubName={row.clubName ?? "Club eliminado"} />)}</ul>
              </Panel>
            )}
          </div>
        </>
      )}
    </Page>
  )
}
