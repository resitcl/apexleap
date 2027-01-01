export const dynamic = "force-dynamic"

import Link from "next/link"
import { Plus } from "lucide-react"
import { ExportPaymentStatusButton } from "@/components/athletes/ExportPaymentStatusButton"
import { BulkMarkAsPaidButton } from "@/components/payments/BulkMarkAsPaidButton"
import { ExportPaymentsButton } from "@/components/payments/ExportPaymentsButton"
import { ImportPaymentsButton } from "@/components/payments/ImportPaymentsButton"
import { PaymentActions } from "@/components/payments/PaymentActions"
import { PaymentStatusBadge } from "@/components/payments/PaymentStatusBadge"
import { countPaymentFields, paymentsHref, readPaymentFilters, type PaymentFilters, type PaymentParams, type PaymentView } from "@/components/payments/filters"
import { PAYMENT_ACTION, PAYMENT_AMOUNT, PAYMENT_DETAIL, PAYMENT_ROW, PAYMENT_WHAT } from "@/components/payments/row-layout"
import { LiveRow } from "@/components/motion/LiveRow"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { FilterField, FilterRange, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Meter, Page, Pagination, StatStrip, pageWithin } from "@/components/ui/page-kit"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getClubMembershipRole, getClubVocab, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getPaymentReminderHistory } from "@/lib/actions/communications"
import { getPayments, getRepeatedPaymentIds, type PaymentRow } from "@/lib/actions/payments"
import { addDaysYmd, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { getCollections, type UnbilledQuota } from "@/lib/collections"
import { formatDay, formatMoney, plural } from "@/lib/format"
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-methods"
import { reminderAge, type LastReminder } from "@/lib/payment-reminders"
import { UNPAID_STATUSES } from "@/lib/payment-status"
import { cn } from "@/lib/utils"

export const metadata = { title: "Pagos" }

const PAGE_SIZE = 25

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<PaymentParams> }) {
  await requireClubCapabilityPage('finances')
  const params = await searchParams
  const filters = readPaymentFilters(params)
  const { status: view } = filters
  const inUse = countPaymentFields(filters)
  const filtered = !!(filters.search || filters.athleteId || inUse)
  const [vocab, role, timeZone] = await Promise.all([getClubVocab(), getClubMembershipRole(), getClubTimeZone()])
  const today = todayYmd(timeZone)
  const month = formatDay(today, { month: "long" })

  // «Pagados» parte mostrando los del mes en curso.
  const thisMonthOnly = view === "paid" && !filters.athleteId && !filters.paidFrom && !filters.paidTo
  const query = thisMonthOnly ? { ...filters, ...monthRange(today) } : filters

  const data = await load(query, Number(params.page) || 1).catch(() => null)
  if (!data) {
    return (
      <Page>
        <PageHeader />
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href={paymentsHref(params)}>Reintentar</Link></Button>}>
          No pudimos cargar los cobros.
        </Callout>
      </Page>
    )
  }

  const { collections, payments, unbilled, total, page, reminders, repeated } = data
  const person = filters.athleteId && payments[0]?.athletes?.name
  const register = <Button asChild><Link href="/dashboard/payments/new"><Plus />Registrar pago</Link></Button>
  const canRequest = role === "admin" || role === "admin_athlete"

  const chip = (to: PaymentView, label: string, count?: number) => (
    <FilterLink
      href={paymentsHref({ ...filters, status: to, paidFrom: "", paidTo: "" })}
      active={view === to}
      // Las cantidades son de todo el club: con una búsqueda puesta no calzarían con la lista.
      count={filtered ? undefined : count}
    >
      {label}
    </FilterLink>
  )

  return (
    <Page>
      <PageHeader
        more={
          <>
            <BulkMarkAsPaidButton />
            <ImportPaymentsButton />
            {view !== "unbilled" && <ExportPaymentsButton filters={query} />}
            <ExportPaymentStatusButton />
          </>
        }
        actions={register}
      />

      <StatStrip
        stats={[
          {
            label: `Cobrado en ${month}`,
            value: formatMoney(collections.collected.amount),
            hint: collections.goal > 0 && (
              <span className="mt-1 flex max-w-md flex-col gap-2.5">
                <Meter value={collections.progress} label={`Se ha cobrado el ${collections.progress}% de ${month}`} />
                {collections.progress}% de {formatMoney(collections.goal)}
              </span>
            ),
          },
          {
            label: `Falta cobrar de ${month}`,
            value: formatMoney(collections.missing.amount),
            hint: collections.missing.athletes > 0
              ? plural(collections.missing.athletes, vocab.athlete.toLowerCase(), vocab.athletes.toLowerCase())
              : "nadie debe la cuota de este mes",
          },
          {
            label: "Vencido en total",
            value: formatMoney(collections.overdue.amount),
            tone: collections.overdue.payments > 0 ? "danger" : undefined,
            hint: collections.overdue.payments > 0
              ? `${plural(collections.overdue.athletes, vocab.athlete.toLowerCase(), vocab.athletes.toLowerCase())}, el más antiguo hace ${plural(collections.overdue.oldestDays, "día", "días")}`
              : "no hay pagos atrasados",
          },
        ]}
      />

      <ListFilters
        searchLabel="Nombre, correo o RUT"
        active={inUse}
        chips={
          <FilterRow label="Qué pagos ver">
            {chip("open", "Por cobrar", collections.unpaid)}
            {chip("overdue", "Vencidos", collections.overdue.payments)}
            {chip("validate", "Por validar", collections.toValidate)}
            {chip("paid", view === "paid" && !thisMonthOnly ? "Pagados" : `Pagados en ${month}`, collections.collected.payments)}
            {(collections.unbilled.length > 0 || view === "unbilled") && chip("unbilled", "Sin cuota emitida", collections.unbilled.length)}
            {chip("all", "Todos")}
          </FilterRow>
        }
        fields={view !== "unbilled" && (
          <>
            <FilterField label="Medio de pago">
              <select name="paymentMethod" defaultValue={filters.paymentMethod} className="field w-full font-normal">
                <option value="">Todos</option>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </FilterField>
            <FilterField label="Concepto">
              <input name="concept" defaultValue={filters.concept} autoComplete="off" className="field w-full font-normal" />
            </FilterField>
            <FilterRange
              label="Monto"
              from={{ name: "amountMin", type: "number", min: 0, inputMode: "numeric", placeholder: "$0", defaultValue: filters.amountMin }}
              to={{ name: "amountMax", type: "number", min: 0, inputMode: "numeric", placeholder: "Sin tope", defaultValue: filters.amountMax }}
            />
            <FilterRange
              label="Fecha de vencimiento"
              from={{ name: "from", type: "date", defaultValue: filters.from }}
              to={{ name: "to", type: "date", defaultValue: filters.to }}
            />
            <FilterRange
              label="Fecha de pago"
              from={{ name: "paidFrom", type: "date", defaultValue: filters.paidFrom }}
              to={{ name: "paidTo", type: "date", defaultValue: filters.paidTo }}
            />
          </>
        )}
      />

      {filtered && total > 0 && (
        <p className="-mb-2 text-muted-foreground">
          {plural(total, "pago", "pagos")}{person && ` de ${person}`}
          {" · "}
          <Link href="/dashboard/payments" className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
        </p>
      )}

      {total === 0 ? (
        <Nothing view={view} filtered={filtered} month={month} athletes={vocab.athletes.toLowerCase()} register={register} />
      ) : (
        <>
          <div className="sheet overflow-hidden">
            <Table className="max-md:block">
              <TableHeader className="max-md:hidden">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">{vocab.athlete}</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>{view === "paid" ? "Pagado el" : view === "unbilled" ? "Le toca pagar" : "Vence"}</TableHead>
                  {view !== "unbilled" && <TableHead>{view === "paid" ? "Medio de pago" : "Estado"}</TableHead>}
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="max-md:block">
                {unbilled.map((quota) => <UnbilledRow key={quota.athleteId} quota={quota} />)}
                {payments.map((payment) => (
                  <PaymentTableRow
                    key={payment.id}
                    payment={payment}
                    view={view}
                    today={today}
                    timeZone={timeZone}
                    lastReminder={reminders[payment.athlete_id]}
                    repeated={repeated.includes(payment.id)}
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
            href={(n) => paymentsHref({ ...filters, page: String(n) })}
            noun="pagos"
          />
        </>
      )}
    </Page>
  )
}

/** Las cifras del club y la página pedida de la lista. */
async function load(filters: PaymentFilters, asked: number) {
  if (filters.status === "unbilled") {
    const collections = await getCollections()
    const term = filters.search.trim().toLocaleLowerCase("es")
    const quotas = collections.unbilled.filter((q) =>
      (!term || q.athleteName.toLocaleLowerCase("es").includes(term)) && (!filters.athleteId || q.athleteId === filters.athleteId))
    const page = pageWithin(asked, quotas.length, PAGE_SIZE)
    return {
      collections,
      payments: [] as PaymentRow[],
      unbilled: quotas.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      total: quotas.length,
      page,
      reminders: {} as Record<string, LastReminder>,
      repeated: [] as string[],
    }
  }

  let page = Math.max(1, Math.floor(asked))
  const read = () => getPayments({ ...filters, page, limit: PAGE_SIZE })
  const [collections, first] = await Promise.all([getCollections(), read().catch(() => null)])
  let found = first
  // Un pago que se registra sale de «Por cobrar», y la última página puede dejar de existir: se vuelve a la primera.
  if (!found || (page > 1 && found.payments.length === 0)) {
    page = 1
    found = await read()
  }
  const { payments, total } = found
  const [reminders, repeated] = await Promise.all([
    getPaymentReminderHistory(payments.filter((p) => UNPAID_STATUSES.includes(p.status)).map((p) => p.athlete_id)),
    getRepeatedPaymentIds(payments),
  ])
  return { collections, payments, unbilled: [] as UnbilledQuota[], total, page, reminders, repeated }
}

/** Primer y último día del mes de `today`. */
function monthRange(today: string) {
  const start = `${today.slice(0, 7)}-01`
  return { paidFrom: start, paidTo: addDaysYmd(`${addDaysYmd(start, 31).slice(0, 7)}-01`, -1) }
}

function PaymentTableRow({ payment, view, today, timeZone, lastReminder, repeated, canRequest }: {
  payment: PaymentRow
  view: PaymentView
  today: string
  timeZone: string
  lastReminder?: LastReminder
  repeated: boolean
  canRequest: boolean
}) {
  const plan = payment.plans?.name ?? payment.concept
  const paidOn = payment.paid_at && formatDay(payment.paid_at)
  const method = PAYMENT_METHOD_LABELS[payment.payment_method ?? ""] ?? payment.payment_method
  const unpaid = UNPAID_STATUSES.includes(payment.status)
  const due = formatDay(payment.due_date)
  const notes = [
    unpaid && lastReminder && `Cobro enviado ${reminderAge(lastReminder.sentAt, timeZone)}`,
    unpaid && payment.payment_method === "cash" && "Avisó que paga en efectivo",
    repeated && "Tiene otro cobro del mismo mes",
  ].filter(Boolean)

  return (
    <LiveRow>
    <TableRow className={PAYMENT_ROW}>
      <TableCell className={PAYMENT_WHAT}>
        {payment.athletes
          ? <Link href={`/dashboard/athletes/${payment.athletes.id}`} className="block truncate font-medium hover:underline">{payment.athletes.name}</Link>
          : <span className="text-muted-foreground">Sin ficha</span>}
        <span className="block truncate text-muted-foreground md:hidden">{plan}</span>
        {notes.map((note) => <span key={note as string} className="block truncate text-xs text-subtle-foreground">{note}</span>)}
      </TableCell>
      <TableCell className="text-muted-foreground max-md:hidden">
        <span className="block max-w-52 truncate" title={payment.concept}>{plan}</span>
      </TableCell>
      {view === "paid" ? (
        <>
          <TableCell className="text-muted-foreground tabular-nums max-md:hidden">{paidOn}</TableCell>
          <TableCell className={cn(PAYMENT_DETAIL, "text-muted-foreground")}>
            {method ?? "Sin especificar"}
            <span className="md:hidden">{paidOn && `, el ${paidOn}`}</span>
          </TableCell>
        </>
      ) : (
        <>
          <TableCell className="text-muted-foreground tabular-nums max-md:hidden">{due}</TableCell>
          <TableCell className={PAYMENT_DETAIL}>
            <span className="flex flex-wrap items-center gap-x-2">
              <PaymentStatusBadge payment={payment} today={today} />
              {payment.status === "paid"
                ? paidOn && <span className="text-xs text-muted-foreground">el {paidOn}</span>
                : unpaid && payment.status !== "overdue" && <span className="text-xs text-muted-foreground md:hidden">vence el {due}</span>}
            </span>
          </TableCell>
        </>
      )}
      <TableCell className={PAYMENT_AMOUNT}>{formatMoney(payment.amount)}</TableCell>
      <TableCell className={PAYMENT_ACTION}>
        <PaymentActions payment={payment} lastReminder={lastReminder} canRequest={canRequest} />
      </TableCell>
    </TableRow>
    </LiveRow>
  )
}

function UnbilledRow({ quota }: { quota: UnbilledQuota }) {
  const plan = quota.planName ?? "Sin plan"
  const date = formatDay(quota.date)
  return (
    <TableRow className={PAYMENT_ROW}>
      <TableCell className={PAYMENT_WHAT}>
        <Link href={`/dashboard/athletes/${quota.athleteId}`} className="block truncate font-medium hover:underline">{quota.athleteName}</Link>
        <span className="block truncate text-muted-foreground md:hidden">{plan}</span>
      </TableCell>
      <TableCell className="text-muted-foreground max-md:hidden">{plan}</TableCell>
      <TableCell className={cn(PAYMENT_DETAIL, "text-muted-foreground tabular-nums")}>
        <span className="md:hidden">Le toca pagar el </span>{date}
      </TableCell>
      <TableCell className={PAYMENT_AMOUNT}>{formatMoney(quota.amount)}</TableCell>
      <TableCell className={PAYMENT_ACTION}>
        <Button asChild variant="ghost" size="sm" className="text-primary hover:text-primary max-md:h-11">
          <Link href={`/dashboard/payments/new?athleteId=${quota.athleteId}`}>Registrar pago</Link>
        </Button>
      </TableCell>
    </TableRow>
  )
}

function Nothing({ view, filtered, month, athletes, register }: {
  view: PaymentView
  filtered: boolean
  month: string
  athletes: string
  register: React.ReactNode
}) {
  if (filtered) {
    return (
      <EmptyState
        title="Ningún pago coincide"
        description="Prueba con otro nombre o quita los filtros."
        action={<Button asChild variant="outline"><Link href="/dashboard/payments">Quitar filtros</Link></Button>}
      />
    )
  }
  const text: Record<PaymentView, [string, string]> = {
    open: ["No hay cuotas por cobrar", "Cuando se emita la próxima cuota, aparecerá aquí."],
    overdue: ["No hay pagos vencidos", `Todos tus ${athletes} están al día.`],
    validate: ["No hay pagos por validar", "Cuando alguien avise que transfirió o que paga en efectivo, aparecerá aquí."],
    paid: [`Todavía no hay pagos en ${month}`, "Los que registres o lleguen en línea aparecerán aquí."],
    unbilled: ["No falta emitir ninguna cuota", `Todos los que pagan en ${month} ya tienen la suya.`],
    all: ["Todavía no hay pagos", "Registra el primer cobro."],
  }
  const [title, description] = text[view]
  return <EmptyState title={title} description={description} action={view === "all" ? register : undefined} />
}
