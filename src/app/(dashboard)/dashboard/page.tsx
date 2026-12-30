import type { ReactNode } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronRight, Plus, UserPlus } from "lucide-react"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { EmptyState, Meter, Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { getClubVocab, getUserRole } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { daysBetweenYmd } from "@/lib/billing-utils"
import { formatDay, formatMoney, plural } from "@/lib/format"
import { getHomeOverview, type ClassToday } from "@/lib/home-overview"
import type { SportVocab } from "@/lib/sport-vocab"
import { cn } from "@/lib/utils"

export const metadata = { title: "Inicio" }

export const dynamic = "force-dynamic"

type Overview = Awaited<ReturnType<typeof getHomeOverview>>

export default async function DashboardPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const role = await getUserRole().catch(() => "admin" as const)
  if (role === "athlete") redirect("/dashboard/athlete")

  const [vocab, overview] = await Promise.all([getClubVocab(), getHomeOverview()])
  const { today, athletes, attendance, classes, money, upcoming } = overview

  const athlete = vocab.athlete.toLowerCase()
  const people = vocab.athletes.toLowerCase()
  const newAthlete = (
    <Button asChild variant={money ? "outline" : "default"}>
      <Link href="/dashboard/athletes/new"><UserPlus />Nuevo {athlete}</Link>
    </Button>
  )

  const month = monthName(today)
  const tasks = pendingTasks(overview, vocab)
  const isNew = athletes.total === 0

  return (
    <Page>
      <PageHeader
        description={capitalize(formatDay(today, { weekday: "long", day: "numeric", month: "long" }).replace(",", ""))}
        actions={
          <>
            {/* En celular queda un solo botón: agregar alumnos está a un toque, en su sección. */}
            {money ? <span className="contents max-md:hidden">{newAthlete}</span> : newAthlete}
            {money && (
              <Button asChild>
                <Link href="/dashboard/payments/new"><Plus />Registrar pago</Link>
              </Button>
            )}
          </>
        }
      />

      {isNew ? (
        <EmptyState
          title={`Agrega a tu primer ${athlete}`}
          description="Con su ficha creada podrás tomar asistencia, asignarle un plan y registrar sus pagos."
          action={newAthlete}
        />
      ) : (
        <>
          <StatStrip
            stats={[
              {
                label: `${vocab.athletes} activos`,
                value: athletes.active,
                hint: athletes.newThisMonth > 0 ? `${plural(athletes.newThisMonth, "nuevo", "nuevos")} este mes` : "Ninguno nuevo este mes",
                href: "/dashboard/athletes?status=active",
              },
              { label: "Asistencias de hoy", value: attendance.today, hint: classesLeft(classes), href: "/dashboard/attendance" },
              money && {
                label: `Cobrado en ${month}`,
                value: formatMoney(money.collected.amount),
                hint: `${formatMoney(money.previous.amount)} en ${monthName(`${money.previous.month}-01`)}`,
                href: "/dashboard/payments?status=paid",
              },
              money && {
                label: "Vencido",
                value: formatMoney(money.overdue.amount),
                hint: money.overdue.athletes > 0 ? `${plural(money.overdue.athletes, `${athlete} debe`, `${people} deben`)} pagos` : "Nadie debe pagos",
                href: "/dashboard/payments?status=overdue",
              },
            ]}
          />

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-6">
              <Panel title="Por resolver" flush>
                {tasks.length > 0
                  ? <ul>{tasks.map((task) => <Row key={task.href + task.title} {...task} />)}</ul>
                  : <p className="border-t border-row px-4 py-4 text-muted-foreground md:px-5">Está todo al día.</p>}
              </Panel>

              <Panel title="Clases de hoy" flush>
                {classes.length > 0 ? (
                  <ul>
                    {classes.map((c) => (
                      <Row
                        key={c.id}
                        lead={
                          <div className="w-14 shrink-0 tabular-nums md:w-24">
                            <p className="font-medium">{c.start}</p>
                            <p className="text-muted-foreground">a {c.end}</p>
                          </div>
                        }
                        title={c.name}
                        detail={[c.venue, c.attendance > 0 && plural(c.attendance, "asistencia", "asistencias")].filter(Boolean).join(", ")}
                        {...(c.ended && c.attendance > 0
                          ? { action: "Ver asistencia", href: `/dashboard/attendance?tab=sessions&scheduleId=${c.id}&from=${today}&to=${today}` }
                          : { action: "Tomar asistencia", href: "/dashboard/attendance", strong: true })}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="border-t border-row px-4 py-4 text-muted-foreground md:px-5">Hoy no hay clases.</p>
                )}
              </Panel>
            </div>

            <div className="flex min-w-0 flex-col gap-6">
              {money && money.goal > 0 && (
                <Panel title={`Cobranza de ${month}`}>
                  <p className="text-2xl font-semibold tracking-[-0.01em] tabular-nums">{money.progress}%</p>
                  <Meter value={money.progress} label={`${money.progress}% cobrado`} className="my-2" />
                  <dl className="space-y-1.5">
                    <Line label={money.collected.athletes === 1 ? `Pagó 1 ${athlete}` : `Pagaron ${money.collected.athletes} ${people}`} value={formatMoney(money.collected.amount)} />
                    {money.missing.athletes > 0 && (
                      <Line label={money.missing.athletes === 1 ? `Falta 1 ${athlete}` : `Faltan ${money.missing.athletes} ${people}`} value={formatMoney(money.missing.amount)} />
                    )}
                  </dl>
                </Panel>
              )}

              <Panel title="Asistencia de los últimos 7 días">
                <WeekChart days={attendance.days} />
              </Panel>

              {upcoming.length > 0 && (
                <Panel title="Próximos eventos" flush>
                  <ul>
                    {upcoming.map((item) => (
                      <li key={item.key} className="relative flex gap-4 border-t border-row px-4 py-2.5 transition-colors hover:bg-accent md:px-5">
                        <span className="w-14 shrink-0 font-medium">{formatDay(item.date)}</span>
                        <span className="min-w-0">
                          <Link href={item.href} className="block font-medium break-words outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">
                            {item.title}
                          </Link>
                          {item.detail && <span className="block text-muted-foreground">{item.detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </Page>
  )
}

type Task = { title: string; detail: string; action: string; href: string }

/** Fila con una sola acción. En celular se toca la fila entera. */
function Row({ lead, title, detail, action, href, strong }: Task & { lead?: ReactNode; strong?: boolean }) {
  return (
    <li className="relative flex items-center gap-4 border-t border-row px-4 py-2.5 max-md:active:bg-accent md:px-5">
      {lead}
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {detail && <p className="text-muted-foreground">{detail}</p>}
      </div>
      <Button asChild variant={strong ? "outline" : "ghost"} className={cn("max-md:hidden", !strong && "-mr-3.5 text-primary hover:text-primary")}>
        <Link href={href}>{action}</Link>
      </Button>
      <Link href={href} aria-label={`${action}: ${title}`} className="rounded-md text-subtle-foreground outline-none after:absolute after:inset-0 focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden">
        <ChevronRight aria-hidden className="size-5" />
      </Link>
    </li>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
}

/** Siete barras con su cifra encima; la de hoy, en el color del club. */
function WeekChart({ days }: { days: Overview["attendance"]["days"] }) {
  const max = Math.max(...days.map((d) => d.count), 1)
  return (
    <ol className="grid grid-cols-7 items-end gap-2 text-xs">
      {days.map((day, i) => (
        <li key={day.date} className="flex flex-col items-center gap-1.5">
          <span className="sr-only">
            {formatDay(day.date, { weekday: "long", day: "numeric" })}: {plural(day.count, "asistencia", "asistencias")}
          </span>
          <span aria-hidden className="text-muted-foreground tabular-nums">{day.count || ""}</span>
          <span
            aria-hidden
            className={cn("w-full max-w-6 rounded-t-sm", i === days.length - 1 ? "bg-primary" : "bg-input")}
            style={{ height: Math.max(2, Math.round((day.count / max) * 84)) }}
          />
          <span aria-hidden className="text-subtle-foreground">{formatDay(day.date, { weekday: "short" }).slice(0, 3)}</span>
        </li>
      ))}
    </ol>
  )
}

/** Lo que alguien del club tiene que resolver, con lo más urgente primero. */
function pendingTasks({ pending, money, today }: Overview, vocab: SportVocab): Task[] {
  const people = (n: number) => plural(n, vocab.athlete.toLowerCase(), vocab.athletes.toLowerCase())
  const { requests, endingSubscriptions: ending, expiringDocuments, expiredDocuments, graduations } = pending
  const seeAthletes = `Ver ${vocab.athletes.toLowerCase()}`
  const tasks: (Task | false | null)[] = [
    money && money.toValidate > 0 && {
      title: plural(money.toValidate, "transferencia por validar", "transferencias por validar"),
      detail: "Revisa el comprobante y confirma el pago.",
      action: "Validar pagos",
      href: "/dashboard/payments?status=validate",
    },
    money && money.overdue.payments > 0 && {
      title: plural(money.overdue.payments, "pago vencido", "pagos vencidos"),
      detail: money.overdue.payments === 1
        ? `Son ${formatMoney(money.overdue.amount)} y lleva ${plural(money.overdue.oldestDays, "día", "días")} de atraso.`
        : `Suman ${formatMoney(money.overdue.amount)}. El más antiguo lleva ${plural(money.overdue.oldestDays, "día", "días")}.`,
      action: "Ver pagos",
      href: "/dashboard/payments?status=overdue",
    },
    requests > 0 && {
      title: plural(requests, "solicitud por aprobar", "solicitudes por aprobar"),
      detail: requests === 1 ? "Espera tu respuesta para inscribirse." : "Esperan tu respuesta para inscribirse.",
      action: requests === 1 ? "Ver solicitud" : "Ver solicitudes",
      href: "/dashboard/athletes/pending",
    },
    money && ending.length > 0 && {
      title: plural(ending.length, "suscripción vence esta semana", "suscripciones vencen esta semana"),
      detail: ending.length === 1
        ? `Termina ${dayInWords(ending[0], today)}.`
        : ending[0] === ending[ending.length - 1]
          ? `Todas terminan ${dayInWords(ending[0], today)}.`
          : `La primera termina ${dayInWords(ending[0], today)}.`,
      action: "Ver suscripciones",
      href: "/dashboard/subscriptions?expiring=7",
    },
    expiredDocuments + expiringDocuments > 0 && {
      title: expiredDocuments > 0
        ? plural(expiredDocuments, "documento vencido", "documentos vencidos")
        : plural(expiringDocuments, "documento por vencer", "documentos por vencer"),
      detail: expiredDocuments === 0
        ? `${expiringDocuments === 1 ? "Vence" : "Vencen"} en los próximos 30 días.`
        : expiringDocuments === 0
          ? "Hay que pedir uno nuevo."
          : `${expiringDocuments === 1 ? "Otro vence" : `Otros ${expiringDocuments} vencen`} en los próximos 30 días.`,
      action: "Ver documentos",
      href: "/dashboard/documents",
    },
    money && pending.withoutPlan > 0 && {
      title: `${people(pending.withoutPlan)} sin plan`,
      detail: pending.withoutPlan === 1 ? "Está activo, pero no se le cobra nada." : "Están activos, pero no se les cobra nada.",
      action: seeAthletes,
      href: "/dashboard/athletes?payStatus=none&status=active",
    },
    pending.absent > 0 && {
      title: `${people(pending.absent)} sin venir hace más de 30 días`,
      detail: pending.absent === 1 ? "Escríbele antes de que se retire." : "Escríbeles antes de que se retiren.",
      action: seeAthletes,
      href: "/dashboard/athletes?only=absent",
    },
    graduations && graduations.isSet && graduations.ready.length > 0 && {
      title: `${people(graduations.ready.length)} ${graduations.ready.length === 1 ? "listo" : "listos"} para graduarse`,
      detail: `${names(graduations.ready)} ya ${graduations.ready.length === 1 ? "tiene" : "tienen"} las clases para su próximo grado o cinturón.`,
      action: "Ver graduaciones",
      href: "/dashboard/graduations?ver=listos",
    },
    graduations && !graduations.isSet && {
      title: "Define las clases de cada grado y cinturón",
      detail: `Tus ${vocab.athletes.toLowerCase()} verán cuánto les falta para graduarse.`,
      action: "Definir clases",
      href: "/dashboard/graduations",
    },
    pending.withoutEmergencyContact > 0 && {
      title: `${people(pending.withoutEmergencyContact)} sin contacto de emergencia`,
      detail: "Puedes pedirles que lo completen desde su portal.",
      action: seeAthletes,
      href: "/dashboard/athletes?only=emergency",
    },
  ]
  return tasks.filter((task): task is Task => !!task)
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const monthName = (ymd: string) => formatDay(ymd, { month: "long" })

/** «hoy», «mañana» o «el 3 de enero». */
function dayInWords(ymd: string, today: string): string {
  const days = daysBetweenYmd(today, ymd)
  return days === 0 ? "hoy" : days === 1 ? "mañana" : `el ${formatDay(ymd, { day: "numeric", month: "long" })}`
}

/** «Ana», «Ana y Luis» o «Ana, Luis y 3 más», solo con el nombre de pila. */
function names(list: string[]): string {
  const short = list.map((name) => name.split(" ")[0])
  if (short.length <= 2) return short.join(" y ")
  return short.length === 3 ? `${short[0]}, ${short[1]} y ${short[2]}` : `${short[0]}, ${short[1]} y ${short.length - 2} más`
}

function classesLeft(classes: ClassToday[]): string {
  const left = classes.filter((c) => !c.ended)
  if (classes.length === 0) return "Hoy no hay clases"
  if (left.length === 0) return "Ya terminaron las clases"
  return left.length === 1 ? `Falta la clase de las ${left[0].start}` : `Faltan ${left.length} clases`
}
