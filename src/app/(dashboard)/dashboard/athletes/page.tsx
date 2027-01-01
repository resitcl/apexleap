export const dynamic = "force-dynamic"

import Link from "next/link"
import { Plus } from "lucide-react"
import { Belt } from "@/components/athlete/belt-visual"
import { AthleteRowActions } from "@/components/athletes/AthleteRowActions"
import { BulkStatusButton } from "@/components/athletes/BulkStatusButton"
import { ExportAthletesButton } from "@/components/athletes/ExportAthletesButton"
import { SendInvitationDialog } from "@/components/athletes/SendInvitationDialog"
import { ATHLETE_SITUATIONS, ATHLETE_SORTS, athletesHref, countAthleteFields, readAthleteFilters, type AthleteParams } from "@/components/athletes/filters"
import { PersonLink, PersonTravel } from "@/components/motion/person"
import { LiveRow } from "@/components/motion/LiveRow"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FilterField, FilterRange, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination, pageWithin } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getCategories } from "@/lib/actions/categories"
import { getClubMembershipRole, getClubSportType, getClubVocab, hasClubCapability, requireClubStaffPage } from "@/lib/actions/club-context"
import { getPaymentReminderHistory } from "@/lib/actions/communications"
import { getPlans } from "@/lib/actions/plans"
import { getAthleteList, type AthleteListItem } from "@/lib/athlete-list"
import { ATHLETE_STATUS_LABELS } from "@/lib/athlete-rules"
import { isBjj, rankName } from "@/lib/belt-progression"
import { formatDay, formatMoney, plural } from "@/lib/format"
import { vocabTitle } from "@/lib/page-title"
import { reminderAge, type LastReminder } from "@/lib/payment-reminders"
import { ATHLETE_PAYMENT_STATUS_LABELS, type AthletePaymentStatus } from "@/lib/payment-status"
import { cn } from "@/lib/utils"

export const generateMetadata = () => vocabTitle((v) => v.athletes)

const PAGE_SIZE = 25

export default async function AthletesPage({ searchParams }: { searchParams: Promise<AthleteParams> }) {
  await requireClubStaffPage()
  const params = await searchParams
  const filters = readAthleteFilters(params)
  const { payStatus } = filters
  const inUse = countAthleteFields(filters)
  const filtered = !!(filters.search || inUse)

  const [vocab, role, canCharge, sport, list, plans, categories] = await Promise.all([
    getClubVocab(),
    getClubMembershipRole(),
    hasClubCapability("finances").catch(() => false),
    getClubSportType().catch(() => null),
    getAthleteList(filters).catch((err) => {
      console.error("[alumnos] no se pudo cargar la lista:", err)
      return null
    }),
    getPlans().catch(() => []),
    getCategories().catch(() => []),
  ])
  const athlete = vocab.athlete.toLowerCase()
  const people = vocab.athletes.toLowerCase()
  const create = <Button asChild><Link href="/dashboard/athletes/new"><Plus />Nuevo {athlete}</Link></Button>

  if (!list) {
    return (
      <Page>
        <PageHeader actions={create} />
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href={athletesHref(params)}>Reintentar</Link></Button>}>
          No pudimos cargar la lista.
        </Callout>
      </Page>
    )
  }

  const { counts, today, timeZone } = list
  const total = list.athletes.length
  const page = pageWithin(params.page, total, PAGE_SIZE)
  const athletes = list.athletes.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const reminders = await getPaymentReminderHistory(athletes.filter((a) => a.payStatus === "overdue" || a.payStatus === "due").map((a) => a.id))
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]))
  const canRequest = role === "admin" || role === "admin_athlete"

  const chip = (to: AthletePaymentStatus | "", label: string, count: number) => (
    <FilterLink href={athletesHref({ ...filters, payStatus: to })} active={payStatus === to} count={count}>{label}</FilterLink>
  )
  const status = (to: AthletePaymentStatus) => chip(to, ATHLETE_PAYMENT_STATUS_LABELS[to], counts[to])

  return (
    <Page>
      <PageHeader
        more={
          <>
            <SendInvitationDialog />
            <BulkStatusButton athlete={athlete} athletes={people} />
            <ExportAthletesButton filters={filters} />
          </>
        }
        actions={create}
      />

      <ListFilters
        searchLabel="Nombre, correo o RUT"
        active={inUse}
        chips={
          <FilterRow label="Estado de pago">
            {chip("", "Todos", list.total)}
            {status("overdue")}
            {status("validate")}
            {(counts.due > 0 || payStatus === "due") && status("due")}
            {status("current")}
            {status("none")}
          </FilterRow>
        }
        fields={
          <>
            <Select label="Mostrar solo" name="only" value={filters.only} options={Object.entries(ATHLETE_SITUATIONS)} all="A todos" />
            <Select label="Estado" name="status" value={filters.status} all="Todos menos los de baja" options={Object.entries(ATHLETE_STATUS_LABELS)} />
            <Select label="Salud" name="health" value={filters.health} options={[["healthy", "Apto"], ["observation", "En observación"], ["injured", "Lesionado"]]} />
            <Select label="Plan" name="planId" value={filters.planId} options={plans.map((p) => [p.id, p.name])} />
            <Select label="Suscripción" name="subStatus" value={filters.subStatus} all="Todas" options={[["active", "Activa"], ["paused", "En pausa"], ["expired", "Vencida"], ["cancelled", "Cancelada"]]} />
            {categories.length > 1 && <Select label="Categoría" name="categoryId" value={filters.categoryId} all="Todas" options={categories.map((c) => [c.id, c.name])} />}
            <FilterRange
              label="Edad"
              from={{ name: "ageMin", type: "number", min: 0, max: 120, inputMode: "numeric", placeholder: "Desde", defaultValue: filters.ageMin }}
              to={{ name: "ageMax", type: "number", min: 0, max: 120, inputMode: "numeric", placeholder: "Hasta", defaultValue: filters.ageMax }}
            />
            <FilterRange
              label="Deuda vencida"
              from={{ name: "debtMin", type: "number", min: 0, inputMode: "numeric", placeholder: "$0", defaultValue: filters.debtMin }}
              to={{ name: "debtMax", type: "number", min: 0, inputMode: "numeric", placeholder: "Sin tope", defaultValue: filters.debtMax }}
            />
            <FilterField label="Asistencias, como mínimo">
              <input name="minAtt" type="number" min={0} inputMode="numeric" defaultValue={filters.minAtt} className="field w-full font-normal" />
            </FilterField>
            <Select label="Ordenar por" name="sort" value={filters.sort} options={Object.entries(ATHLETE_SORTS)} />
          </>
        }
      />

      {filtered && total > 0 && (
        <p className="-mb-2 text-muted-foreground">
          {plural(total, athlete, people)}
          {" · "}
          <Link href="/dashboard/athletes" className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
        </p>
      )}

      {total > 0 ? (
        <>
          <div className="sheet overflow-hidden">
            <Table className="max-md:block">
              <TableHeader className="max-md:hidden">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">{vocab.athlete}</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Último pago</TableHead>
                  <TableHead>Próximo cobro</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="max-md:block">
                {athletes.map((item) => (
                  <AthleteRow
                    key={item.id}
                    athlete={item}
                    showBelt={isBjj(sport)}
                    category={categoryNames.get(item.categoryId ?? "")}
                    today={today}
                    timeZone={timeZone}
                    lastReminder={reminders[item.id]}
                    canCharge={canCharge}
                    canRequest={canRequest}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            href={(n) => athletesHref({ ...filters, page: String(n) })}
            noun={people}
          />
        </>
      ) : filtered || payStatus ? (
        <EmptyState
          title={filtered ? "Nadie coincide" : `No hay nadie en «${ATHLETE_PAYMENT_STATUS_LABELS[payStatus as AthletePaymentStatus] ?? payStatus}»`}
          description={filtered ? "Prueba con otro nombre o quita los filtros." : undefined}
          action={<Button asChild variant="outline"><Link href="/dashboard/athletes">{filtered ? "Quitar filtros" : "Ver a todos"}</Link></Button>}
        />
      ) : (
        <EmptyState
          title={`Agrega a tu primer ${athlete}`}
          description="Con su ficha creada podrás asignarle un plan, cobrarle y marcar su asistencia."
          action={create}
        />
      )}
    </Page>
  )
}

function Select({ label, name, value, options, all = "Todos" }: {
  label: string
  name: string
  value: string
  options: [value: string, label: string][]
  /** Opción sin filtro. Sobra si la propia lista trae una con valor vacío. */
  all?: string
}) {
  return (
    <FilterField label={label}>
      <select name={name} defaultValue={value} className="field w-full font-normal">
        {!options.some(([key]) => key === "") && <option value="">{all}</option>}
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </FilterField>
  )
}

/** Lo que se sale de lo normal en una persona. Quien está activo y sano no lleva ninguna marca. */
function conditionOf({ status, health }: AthleteListItem): string | null {
  if (status === "suspended") return "Suspendido"
  if (status === "inactive") return "Inactivo"
  if (health === "injured") return "Lesionado"
  return health === "observation" ? "En observación" : null
}

function AthleteRow({ athlete, showBelt, category, today, timeZone, lastReminder, canCharge, canRequest }: {
  athlete: AthleteListItem
  showBelt: boolean
  category?: string
  today: string
  timeZone: string
  lastReminder?: LastReminder
  canCharge: boolean
  canRequest: boolean
}) {
  const condition = conditionOf(athlete)
  const plan = athlete.planName ?? "Sin plan"
  const rank = showBelt ? athlete.rank : null

  return (
    // En celular la fila completa abre la ficha, y las acciones quedan ahí dentro.
    <LiveRow>
    <TableRow className="group/row max-md:relative max-md:flex max-md:min-h-18 max-md:items-center max-md:gap-3 max-md:px-6">
      <TableCell className="max-md:min-w-0 max-md:flex-1 max-md:px-0 md:max-w-80 md:pl-6">
        <PersonLink
          person={{ id: athlete.id, name: athlete.name, photoUrl: athlete.photoUrl }}
          className="flex min-w-0 items-center gap-3.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:after:absolute max-md:after:inset-0"
        >
          <PersonTravel id={athlete.id} part="photo">
            <PersonAvatar name={athlete.name} photoUrl={athlete.photoUrl} className="size-10" />
          </PersonTravel>
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <PersonTravel id={athlete.id} part="name">
                <span className="truncate font-semibold transition-colors duration-150 group-hover/row:text-primary">{athlete.name}</span>
              </PersonTravel>
              {rank && <span className="max-md:hidden"><Belt {...rank} small label={`Cinturón ${rankName(rank).toLowerCase()}`} /></span>}
              {condition && <Badge variant={condition === "Lesionado" ? "warning" : "secondary"} className="max-md:hidden">{condition}</Badge>}
            </span>
            <span className="block truncate text-xs text-subtle-foreground max-md:hidden">
              {[category !== "General" && category, athlete.email].filter(Boolean).join(" · ")}
            </span>
            <span className="flex items-center gap-2 text-muted-foreground md:hidden">
              {rank && <Belt {...rank} small />}
              <span className="truncate">{[condition, rank ? rankName(rank) : plan].filter(Boolean).join(", ")}</span>
            </span>
          </span>
        </PersonLink>
      </TableCell>
      <TableCell className={cn("max-md:hidden", athlete.subscriptionStatus !== "active" && "text-subtle-foreground")}>
        <span className="block max-w-48 truncate">{plan}</span>
      </TableCell>
      <TableCell className="text-muted-foreground tabular-nums max-md:hidden">{athlete.lastPaidOn && formatDay(athlete.lastPaidOn)}</TableCell>
      <TableCell className="text-muted-foreground tabular-nums max-md:hidden">{athlete.nextBilling && formatDay(athlete.nextBilling)}</TableCell>
      <TableCell className="max-md:shrink-0 max-md:p-0">
        <PayStatus athlete={athlete} today={today} />
        {lastReminder && (
          <span className="mt-0.5 block text-xs text-subtle-foreground max-md:hidden">Cobro enviado {reminderAge(lastReminder.sentAt, timeZone)}</span>
        )}
      </TableCell>
      <TableCell className="w-px py-1 pr-3 pl-0 text-right max-md:hidden">
        {/* A quien se dio de baja primero hay que reactivarlo, desde su ficha. */}
        {athlete.status !== "archived" && (
          <AthleteRowActions athlete={athlete} lastReminder={lastReminder} canCharge={canCharge} canRequest={canRequest} />
        )}
      </TableCell>
    </TableRow>
    </LiveRow>
  )
}

function PayStatus({ athlete, today }: { athlete: AthleteListItem; today: string }) {
  const { status, payStatus, debt, dueOn, subscriptionStatus } = athlete
  if (payStatus === "overdue") return <Badge variant="destructive">Debe {formatMoney(debt)}</Badge>
  if (payStatus === "validate") return <Badge variant="warning">Por validar</Badge>
  if (payStatus === "current") return <Badge variant="success">Al día</Badge>
  if (payStatus === "due") {
    return <Badge variant="secondary">{!dueOn ? "Por cobrar" : dueOn === today ? "Vence hoy" : `${dueOn < today ? "Venció" : "Vence"} el ${formatDay(dueOn)}`}</Badge>
  }
  if (status === "archived") return <Badge variant="secondary">{ATHLETE_STATUS_LABELS.archived}</Badge>
  const without: Record<string, string> = { paused: "Plan en pausa", expired: "Plan vencido", cancelled: "Plan cancelado" }
  return <Badge variant="secondary">{without[subscriptionStatus ?? ""] ?? "Sin plan"}</Badge>
}
