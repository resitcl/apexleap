export const dynamic = "force-dynamic"

import Link from "next/link"
import { Plus } from "lucide-react"
import { ExportSubscriptionsButton } from "@/components/subscriptions/ExportSubscriptionsButton"
import { SubscriptionActions } from "@/components/subscriptions/SubscriptionActions"
import { subscriptionsHref, type SubscriptionFilters } from "@/components/subscriptions/filters"
import { subscriptionStateOn, subscriptionStatusOn } from "@/components/subscriptions/status"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FilterField, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination, StatStrip } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getAthleteNames } from "@/lib/actions/athletes"
import { getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPlans } from "@/lib/actions/plans"
import { getSubscriptions, getSubscriptionStats } from "@/lib/actions/subscriptions"
import { currentSubscription } from "@/lib/athlete-rules"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { getCollections } from "@/lib/collections"
import { formatDay, formatMoney, formatPlanPrice, plural } from "@/lib/format"
import { plain } from "@/lib/search-text"

export const metadata = { title: "Suscripciones" }

const PAGE_SIZE = 25

const VIEWS = [
  { value: "", label: "Todas" },
  { value: "active", label: "Activas" },
  { value: "expiring", label: "Por vencer" },
  { value: "paused", label: "Pausadas" },
  { value: "expired", label: "Vencidas" },
  { value: "cancelled", label: "Canceladas" },
]

const DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }

type Subscription = {
  id: string
  athlete_id: string
  plan_id: string | null
  status: string
  created_at: string
  start_date: string | null
  end_date: string | null
  current_period_end: string | null
  athletes: { id: string; name: string; photo_url: string | null } | null
  plans: { id: string; name: string; price: number; billing_cycle: string } | null
}

/**
 * Lo que muestra la página, o `null` si algo falla. En `current` va una suscripción por persona: la vigente
 * o, si no tiene, la última. Cada pago crea una nueva y cancela la anterior, así que con todas la misma
 * persona saldría repetida mes a mes.
 */
async function load() {
  try {
    const [subscriptions, stats, plans, people, { debtors }] = await Promise.all([
      getSubscriptions() as Promise<Subscription[]>,
      getSubscriptionStats(),
      getPlans(),
      getAthleteNames(),
      getCollections(),
    ])
    const byPerson = new Map<string, Subscription[]>()
    for (const s of subscriptions) byPerson.set(s.athlete_id, [...(byPerson.get(s.athlete_id) ?? []), s])
    const withPlan = new Set(subscriptions.filter((s) => s.status === "active").map((s) => s.athlete_id))
    return {
      byPerson,
      current: [...byPerson.values()].map((list) => currentSubscription(list)!),
      plans: plans.map((p) => ({ id: p.id as string, name: p.name as string })),
      // Igual que en Inicio y en Alumnos: quien todavía debe una cuota no cuenta como «sin plan».
      withoutPlan: people.filter((a) => a.status === "active" && !withPlan.has(a.id) && !debtors.has(a.id)).length,
      monthlyIncome: stats.mrr,
    }
  } catch (err) {
    console.error("[suscripciones]", err)
    return null
  }
}

interface PageProps {
  searchParams: Promise<Partial<Record<keyof SubscriptionFilters | "page", string>>>
}

export default async function SubscriptionsPage({ searchParams }: PageProps) {
  await requireClubCapabilityPage('finances')
  const params = await searchParams
  const filters: SubscriptionFilters = {
    search: params.search ?? "",
    status: params.status ?? "",
    planId: params.planId ?? "",
    expiring: params.expiring ?? "",
    athleteId: params.athleteId ?? "",
  }
  const filtered = Object.values(filters).some(Boolean)

  const [loaded, vocab, timeZone] = await Promise.all([load(), getClubVocab(), getClubTimeZone()])
  const today = todayYmd(timeZone)
  const stateOf = (s: Subscription) => subscriptionStateOn(today, s.status, s.end_date)

  // Las cifras son de todo el club: no cambian al filtrar la lista.
  const current = loaded?.current ?? []
  const active = current.filter((s) => ["active", "expiring"].includes(stateOf(s))).length
  const expiring = current.filter((s) => stateOf(s) === "expiring").length

  // Al llegar desde la ficha de alguien se ve su historial completo.
  const list = filters.athleteId ? loaded?.byPerson.get(filters.athleteId) ?? [] : current
  const text = plain(filters.search).trim()
  const subs = list.filter((s) =>
    (!filters.status || stateOf(s) === filters.status || (filters.status === "active" && stateOf(s) === "expiring")) &&
    (!filters.expiring || stateOf(s) === "expiring") &&
    (!filters.planId || s.plan_id === filters.planId) &&
    (!text || plain(s.athletes?.name).includes(text)))
  // Lo que vence primero, arriba.
  if (filters.expiring) subs.sort((a, b) => a.end_date!.localeCompare(b.end_date!))

  const lastPage = Math.max(1, Math.ceil(subs.length / PAGE_SIZE))
  const page = Math.min(Math.max(1, Number(params.page) || 1), lastPage)
  const rows = subs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const person = filters.athleteId ? list[0]?.athletes?.name : undefined
  const assign = <Button asChild><Link href="/dashboard/subscriptions/new"><Plus />Asignar plan</Link></Button>

  return (
    <Page>
      <PageHeader
        more={
          <ExportSubscriptionsButton
            today={today}
            athleteLabel={vocab.athlete}
            subscriptions={subs.map(({ id, status, start_date, end_date, athletes, plans }) => ({ id, status, start_date, end_date, athletes, plans }))}
          />
        }
        actions={assign}
      />

      {!loaded ? (
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href={subscriptionsHref(filters)}>Reintentar</Link></Button>}>
          No pudimos cargar las suscripciones.
        </Callout>
      ) : (
        <>
          <StatStrip
            stats={[
              {
                label: "Activas",
                value: active,
                hint: loaded.withoutPlan > 0 && `${plural(loaded.withoutPlan, vocab.athlete.toLowerCase(), vocab.athletes.toLowerCase())} sin plan`,
              },
              { label: "Ingreso mensual estimado", value: formatMoney(loaded.monthlyIncome), hint: "según los planes activos" },
              {
                label: "Por vencer esta semana",
                value: expiring,
                tone: expiring > 0 ? "warning" : undefined,
                href: subscriptionsHref({ expiring: "7" }),
              },
            ]}
          />

          <ListFilters
            searchLabel="Nombre"
            active={filters.planId ? 1 : 0}
            chips={
              <FilterRow label="Estado">
                {VIEWS.map(({ value, label }) => (
                  <FilterLink
                    key={value}
                    href={subscriptionsHref({
                      ...filters,
                      status: value === "expiring" ? "" : value,
                      expiring: value === "expiring" ? "7" : "",
                    })}
                    active={value === (filters.expiring ? "expiring" : filters.status)}
                  >
                    {label}
                  </FilterLink>
                ))}
              </FilterRow>
            }
            fields={(loaded.plans.length > 1 || filters.planId) && (
              <FilterField label="Plan">
                <select name="planId" defaultValue={filters.planId} className="field w-full font-normal">
                  <option value="">Todos</option>
                  {loaded.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </FilterField>
            )}
          />

          {filtered && subs.length > 0 && (
            <p className="-mb-2 text-muted-foreground">
              {plural(subs.length, "suscripción", "suscripciones")}{person && ` de ${person}`}
              {" · "}
              <Link href="/dashboard/subscriptions" className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
            </p>
          )}

          {rows.length > 0 ? (
            <>
              <div className="overflow-hidden rounded-xl border">
                <Table>
                  <TableHeader className="max-lg:hidden">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-5">{vocab.athlete}</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead className="max-xl:hidden">Precio</TableHead>
                      <TableHead>Vence</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead><span className="sr-only">Acciones</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((sub) => {
                      const { athletes: athlete, plans: plan } = sub
                      const status = subscriptionStatusOn(today, sub.status, sub.end_date)
                      const ends = sub.end_date ? formatDay(sub.end_date, DATE) : null
                      const name = athlete?.name ?? "Sin nombre"
                      const when = ends && sub.status !== 'cancelled' && `${status.label === "Vencida" ? "Venció" : "Vence"} ${ends}`
                      const who = (
                        <>
                          <PersonAvatar name={name} photoUrl={athlete?.photo_url} className="max-lg:size-10" />
                          <span className="min-w-0">
                            <span className="block truncate font-medium group-hover/who:underline">{name}</span>
                            {/* Lo que en computador va en columnas. Primero la fecha: es lo que no puede quedar cortado. */}
                            <span className="flex items-center gap-2 lg:hidden">
                              {status.variant !== "success" && <Badge variant={status.variant} className="md:hidden">{status.label}</Badge>}
                              <span className="truncate text-muted-foreground">{[when, plan?.name].filter(Boolean).join(" · ")}</span>
                            </span>
                          </span>
                        </>
                      )
                      const whoClass = "flex items-center gap-3 py-2.5 pr-3 pl-4 md:pl-5 lg:py-2"

                      return (
                        <TableRow key={sub.id}>
                          <TableCell className="w-full max-w-0 p-0">
                            {athlete
                              ? <Link href={`/dashboard/athletes/${athlete.id}`} className={`${whoClass} group/who outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset`}>{who}</Link>
                              : <div className={whoClass}>{who}</div>}
                          </TableCell>
                          <TableCell className="max-lg:hidden">
                            {plan
                              ? <Link href={`/dashboard/plans/${plan.id}`} className="block max-w-48 truncate hover:underline">{plan.name}</Link>
                              : <span className="text-subtle-foreground">Sin plan</span>}
                          </TableCell>
                          <TableCell className="tabular-nums max-xl:hidden">{plan && formatPlanPrice(plan.price, plan.billing_cycle)}</TableCell>
                          <TableCell className="text-muted-foreground tabular-nums max-lg:hidden">
                            {ends ?? <span className="text-subtle-foreground">Sin fecha</span>}
                          </TableCell>
                          <TableCell className="max-md:hidden"><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                          <TableCell className="py-1 pr-2 pl-0 md:pr-3">
                            <SubscriptionActions
                              id={sub.id}
                              status={sub.status}
                              endDate={sub.end_date}
                              currentPeriodEnd={sub.current_period_end}
                              person={name}
                              plan={plan?.name}
                            />
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={subs.length}
                href={(n) => subscriptionsHref({ ...filters, page: String(n) })}
                noun="suscripciones"
              />
            </>
          ) : filtered ? (
            <EmptyState
              title="Ninguna suscripción coincide"
              description="Prueba con otro nombre o quita los filtros."
              action={<Button asChild variant="outline"><Link href="/dashboard/subscriptions">Quitar filtros</Link></Button>}
            />
          ) : (
            <EmptyState
              title="Todavía no hay suscripciones"
              description={`Asigna un plan a tus ${vocab.athletes.toLowerCase()} y las cuotas se generan solas.`}
              action={assign}
            />
          )}
        </>
      )}
    </Page>
  )
}
