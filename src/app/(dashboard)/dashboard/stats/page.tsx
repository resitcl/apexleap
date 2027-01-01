export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { MonthColumns } from "@/components/finances/MonthColumns"
import { MonthTable } from "@/components/finances/MonthTable"
import { ShareRow } from "@/components/finances/ShareRow"
import { monthName } from "@/components/finances/months"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { Callout, Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { getClubVocab, hasClubCapability, requireClubStaffPage } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getClubStats } from "@/lib/actions/stats"
import { getCollectionHistory } from "@/lib/collections"
import { formatDay, plural } from "@/lib/format"
import { paymentMethodLabel } from "@/lib/payment-methods"

export const metadata = { title: "Reportes" }

export default async function StatsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")
  await requireClubStaffPage()

  const [vocab, seesMoney] = await Promise.all([getClubVocab(), hasClubCapability('finances')])
  const data = await Promise.all([getClubStats(), seesMoney ? getCollectionHistory() : null]).catch(() => null)

  if (!data) {
    return (
      <Page>
        <PageHeader />
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href="/dashboard/stats">Reintentar</Link></Button>}>
          No pudimos cargar los reportes.
        </Callout>
      </Page>
    )
  }

  const [stats, money] = data
  const { injured, observation } = stats.healthDist
  const daily = stats.avgDailyCheckIns

  return (
    <Page>
      <PageHeader />

      <StatStrip
        stats={[
          { label: `${vocab.athletes} activos`, value: stats.totalAthletes.toLocaleString("es-CL") },
          {
            label: "Asistencias este mes",
            value: stats.totalCheckInsLastMonth.toLocaleString("es-CL"),
            hint: daily > 0 && `${daily.toLocaleString("es-CL")} al día en los últimos 30 días`,
          },
          {
            label: "Lesionados",
            value: injured,
            tone: injured > 0 ? "danger" : undefined,
            href: injured > 0 ? "/dashboard/athletes?health=injured" : undefined,
          },
          {
            label: "En observación",
            value: observation,
            tone: observation > 0 ? "warning" : undefined,
            href: observation > 0 ? "/dashboard/athletes?health=observation" : undefined,
          },
        ]}
      />

      {money && <Collections {...money} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <MonthColumns title="Asistencias" months={stats.attendanceByMonth} empty="Todavía no hay asistencias." />
        <MonthColumns title={`${vocab.athletes} nuevos`} months={stats.newAthletesByMonth} empty="Nadie se ha sumado en los últimos 6 meses." />
        <MonthColumns title="Lesiones" months={stats.injuriesByMonth} empty="Sin lesiones en los últimos 6 meses." />
      </div>

      {stats.topByAttendance.length > 0 && (
        <Panel title="Quiénes más vienen" aside={<span className="text-muted-foreground">asistencias en 6 meses</span>} flush>
          {/* En computador van en dos columnas y se leen hacia abajo. */}
          <ol
            className="lg:grid lg:grid-flow-col lg:grid-cols-2"
            style={{ gridTemplateRows: `repeat(${Math.ceil(stats.topByAttendance.length / 2)}, auto)` }}
          >
            {stats.topByAttendance.map((person, i) => (
              <li key={person.id} className="border-t border-row">
                <Link
                  href={`/dashboard/athletes/${person.id}`}
                  className="flex min-h-11 items-center gap-3 px-5 py-2 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-6"
                >
                  <span aria-hidden className="w-5 text-subtle-foreground tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{person.name}</span>
                  <span className="tabular-nums">{person.count.toLocaleString("es-CL")}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </Page>
  )
}

/** Cómo va la cobranza. Solo para quien puede ver las finanzas del club. */
function Collections({ months, methods, aging }: Awaited<ReturnType<typeof getCollectionHistory>>) {
  const thisMonth = monthName(months[months.length - 1].month)
  const collected = methods.reduce((sum, m) => sum + m.amount, 0)
  const overdue = aging.reduce((sum, a) => sum + a.amount, 0)

  return (
    <>
      <Panel title="Cobrado y emitido por mes" flush>
        <div className="border-t border-row">
          <MonthTable
            bars={["Cobrado", "Emitido"]}
            figures={["Sin pagar"]}
            rows={months.map((m) => ({
              label: formatDay(`${m.month}-01`, { month: "short" }).replace(".", ""),
              bars: [m.collected, m.billed],
              figures: [m.unpaid],
            }))}
            inProgress
          />
        </div>
        <p className="border-t border-row px-5 py-3 text-xs text-subtle-foreground md:px-6">
          Cobrado: lo que entró en el mes, aunque la cuota sea de otro. Emitido: las cuotas que vencen ese mes. Sin pagar: lo que falta de ellas.
        </p>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel title="Cobrado por medio de pago" aside={<span className="text-muted-foreground">{thisMonth}</span>} flush>
          {methods.length > 0 ? (
            <ul>
              {methods.map((m) => (
                <ShareRow
                  key={m.method}
                  label={paymentMethodLabel(m.method)}
                  note={plural(m.payments, "pago", "pagos")}
                  amount={m.amount}
                  total={collected}
                  tone="success"
                />
              ))}
            </ul>
          ) : (
            <p className="border-t border-row px-5 py-3 text-muted-foreground md:px-6">Todavía no hay cobros en {thisMonth}.</p>
          )}
        </Panel>

        <Panel
          title="Deuda vencida por antigüedad"
          aside={overdue > 0 && (
            <Button asChild variant="ghost" size="sm"><Link href="/dashboard/payments?status=overdue">Ver pagos</Link></Button>
          )}
          flush
        >
          {overdue > 0 ? (
            <ul>
              {aging.map((a) => (
                <ShareRow
                  key={a.label}
                  label={a.label}
                  note={plural(a.payments, "pago", "pagos")}
                  amount={a.amount}
                  total={overdue}
                  tone="danger"
                />
              ))}
            </ul>
          ) : (
            <p className="border-t border-row px-5 py-3 text-muted-foreground md:px-6">No hay pagos vencidos.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
