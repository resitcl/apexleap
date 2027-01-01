import type { ReactNode } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Plus } from "lucide-react"
import { AthleteMatchStats } from "@/components/athletes/AthleteMatchStats"
import { AttendanceTab } from "@/components/athletes/profile/AttendanceTab"
import { readProfile, type AthleteProfile, type ProfilePlan } from "@/components/athletes/profile/data"
import { DocumentsTab, SOON_DAYS } from "@/components/athletes/profile/DocumentsTab"
import { HealthTab } from "@/components/athletes/profile/HealthTab"
import { NotesForm } from "@/components/athletes/profile/NotesForm"
import { RequestPaymentButton, ValidateTransferButton } from "@/components/athletes/profile/PaymentNotice"
import { PaymentsTab } from "@/components/athletes/profile/PaymentsTab"
import { ProfileMoreActions } from "@/components/athletes/profile/ProfileMoreActions"
import { RestoreButton } from "@/components/athletes/profile/RestoreButton"
import { SummaryTab } from "@/components/athletes/profile/SummaryTab"
import { classNoun } from "@/components/athlete/agenda"
import { capitalize } from "@/components/calendar/format"
import { isExpired, isExpiring } from "@/components/documents/documents"
import { roleLabel } from "@/components/settings/team-roles"
import { PersonTravel } from "@/components/motion/person"
import { PageHeader, TabBar } from "@/components/shell/PageHeader"
import { AddTournamentButton } from "@/components/tournaments/TournamentDialogs"
import { TournamentRecord } from "@/components/tournaments/TournamentRecord"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Callout, Page, Panel } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { getAthleteById } from "@/lib/actions/athletes"
import { getCategories } from "@/lib/actions/categories"
import { getClubMembershipRole, getClubSportType, getClubVocab, hasClubCapability, requireClubStaffPage } from "@/lib/actions/club-context"
import { getPaymentReminderHistory } from "@/lib/actions/communications"
import { getAthleteMatchStats } from "@/lib/actions/matches"
import { getPlans } from "@/lib/actions/plans"
import { getActiveClasses } from "@/lib/actions/schedules"
import { describeAthlete, type AthleteListItem, type AthleteRow } from "@/lib/athlete-list"
import { ATHLETE_STATUS_LABELS, HEALTH_LABELS } from "@/lib/athlete-rules"
import { isBjj } from "@/lib/belt-progression"
import { daysBetweenYmd, formatInClubZone, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, formatMoney, plural } from "@/lib/format"
import { getClubProgression } from "@/lib/graduations"
import { competitorDefaults } from "@/lib/martial-arts-tournament-results"
import { recordTitle } from "@/lib/page-title"
import { reminderAge, type LastReminder } from "@/lib/payment-reminders"
import { isMartialArtsAcademySport, parseTournamentHistory } from "@/lib/sport-fields"
import { lowerFirst, sportIdentity } from "@/lib/sport-identity"
import { competitionWords, type SportVocab } from "@/lib/sport-vocab"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return recordTitle("athletes", (await params).id, "Ficha")
}

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}

export default async function AthleteProfilePage({ params, searchParams }: PageProps) {
  await requireClubStaffPage()
  const [{ id }, { tab: asked = "" }] = await Promise.all([params, searchParams])

  const [athlete, timeZone, vocab, sport, role, canCharge, categories, plans, classes, matchStats, reminders, progression] = await Promise.all([
    getAthleteById(id).catch(() => null),
    getClubTimeZone(),
    getClubVocab(),
    getClubSportType().catch(() => null),
    getClubMembershipRole(),
    hasClubCapability("finances").catch(() => false),
    getCategories().catch(() => []),
    getPlans().catch(() => []),
    getActiveClasses().catch(() => []),
    getAthleteMatchStats(id).catch(() => null),
    getPaymentReminderHistory([id]),
    getClubProgression(),
  ])
  if (!athlete) notFound()

  const today = todayYmd(timeZone)
  const profile = readProfile(athlete, timeZone)
  const summary = describeAthlete(athlete as unknown as AthleteRow, today, timeZone)
  const { name, archivedAt } = profile
  const canRequest = role === "admin" || role === "admin_athlete"
  const noun = classNoun(vocab.session)

  const toReview = profile.documents.filter((d) => isExpired(d, today) || isExpiring(d, today, SOON_DAYS)).length
  const played = matchStats && matchStats.gamesPlayed > 0 ? matchStats : null
  const competes = isMartialArtsAcademySport(sport)
  const tabs = [
    { id: "", label: "Resumen" },
    { id: "pagos", label: "Pagos" },
    { id: "asistencia", label: "Asistencia" },
    played && { id: "partidos", label: "Partidos" },
    competes && { id: "campeonatos", label: vocab.competitions },
    { id: "documentos", label: "Documentos", count: toReview },
    { id: "salud", label: "Salud" },
    { id: "notas", label: "Notas" },
  ].filter((t) => !!t)
  const tab = tabs.some((t) => t.id === asked) ? asked : ""
  const tabHref = (to: string) => `/dashboard/athletes/${id}${to && `?tab=${to}`}`

  const views: Record<string, () => ReactNode> = {
    "": () => (
      <SummaryTab
        profile={profile}
        summary={summary}
        today={today}
        timeZone={timeZone}
        noun={noun}
        sport={sport}
        progression={isBjj(sport) ? progression.settings : null}
        plans={plans.filter((p) => p.is_active).map(({ id, name, price, billing_cycle }): ProfilePlan => ({ id, name, price, billing_cycle }))}
        canCharge={canCharge}
        tabHref={tabHref}
      />
    ),
    pagos: () => <PaymentsTab profile={profile} summary={summary} today={today} lastReminder={reminders[id]} canCharge={canCharge} canRequest={canRequest} />,
    asistencia: () => <AttendanceTab visits={profile.visits} today={today} timeZone={timeZone} noun={noun} />,
    partidos: () => played && <AthleteMatchStats data={played} />,
    campeonatos: () => {
      const entries = parseTournamentHistory(profile.technicalMeta)
      const words = competitionWords(vocab)
      const edit = { athleteId: id, defaults: competitorDefaults(profile.technicalMeta, profile.birthDate, today) }
      const add = !archivedAt && <AddTournamentButton label={`Agregar ${words.one}`} sportType={sport!} {...edit} variant="outline" size="sm" />
      return entries.length > 0 ? (
        <TournamentRecord
          entries={entries}
          sportType={sport!}
          today={today}
          label={vocab.competitions}
          aheadTitle="Donde va"
          aside={add}
          edit={archivedAt ? undefined : edit}
        />
      ) : (
        <Panel flush title={vocab.competitions} aside={add}>
          <p className="border-t border-row px-5 py-10 text-center text-muted-foreground md:px-6">No tiene {words.many} registrad{words.o}s.</p>
        </Panel>
      )
    },
    documentos: () => <DocumentsTab profile={profile} today={today} athleteLabel={vocab.athlete} />,
    salud: () => <HealthTab profile={profile} timeZone={timeZone} />,
    notas: () => <Panel title="Notas"><NotesForm key={profile.notes} athleteId={id} person={name} notes={profile.notes} /></Panel>,
  }

  return (
    <Page>
      <PageHeader
        back={{ href: "/dashboard/athletes", label: vocab.athletes }}
        title={<PersonTravel id={id} part="name"><span className="inline-block">{name}</span></PersonTravel>}
        current={name}
        lead={<PersonTravel id={id} part="photo"><PersonAvatar name={name} photoUrl={profile.photoUrl} className="size-16 md:size-20" /></PersonTravel>}
        status={<Status profile={profile} vocab={vocab} />}
        description={describe(profile, sport, vocab.isTeamSport, categories.find((c) => c.id === profile.categoryId)?.name)}
        more={
          <ProfileMoreActions
            athlete={{ id, name, email: profile.email, status: profile.status, debt: summary.debt, hasAccount: profile.hasAccount, archived: !!archivedAt }}
            lastReminder={reminders[id]}
            classes={classes}
            timeZone={timeZone}
            canWrite={canRequest}
          />
        }
        actions={!archivedAt && canCharge && (
          <Button asChild><Link href={`/dashboard/payments/new?athleteId=${id}`}><Plus />Registrar pago</Link></Button>
        )}
        tabs={<TabBar label={name} current={tabHref(tab)} tabs={tabs.map((t) => ({ href: tabHref(t.id), label: t.label, count: t.count }))} />}
      />

      {archivedAt && <GoneNotice profile={profile} archivedAt={archivedAt} timeZone={timeZone} vocab={vocab} />}
      {!archivedAt && (tab === "" || tab === "pagos") && (
        <PaymentNotices profile={profile} summary={summary} today={today} timeZone={timeZone} lastReminder={reminders[id]} canCharge={canCharge} canRequest={canRequest} />
      )}

      {views[tab]()}
    </Page>
  )
}

/** «Adulto, cinturón café con 4 grados». */
function describe(profile: AthleteProfile, sport: string | null, isTeamSport: boolean, category?: string): string | null {
  const who = sportIdentity(sport, profile.technicalMeta, profile.jerseyNumber, isTeamSport)
  const level = who && `${lowerFirst(who.title)}${who.side ? `${who.belt ? " con " : ", "}${lowerFirst(who.side)}` : ""}`
  return capitalize([category !== "General" && category, level].filter(Boolean).join(", ")) || null
}

function Status({ profile, vocab }: { profile: AthleteProfile; vocab: SportVocab }) {
  const { status, health, clubRole } = profile
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge variant={status === "active" ? "success" : "secondary"}>{ATHLETE_STATUS_LABELS[status] ?? status}</Badge>
      {health !== "healthy" && <Badge variant="warning">{HEALTH_LABELS[health] ?? health}</Badge>}
      {clubRole && clubRole !== "athlete" && <Badge variant="secondary">{roleLabel(clubRole, vocab)}</Badge>}
    </span>
  )
}

/** Por qué esta ficha está fuera de la lista. */
function GoneNotice({ profile, archivedAt, timeZone, vocab }: {
  profile: AthleteProfile
  archivedAt: string
  timeZone: string
  vocab: SportVocab
}) {
  if (profile.clubRole === "admin" || profile.clubRole === "coach") {
    return (
      <Callout tone="info" action={<Button asChild variant="outline" className="text-foreground"><Link href="/dashboard/settings/team">Ver en Equipo</Link></Button>}>
        <strong className="font-semibold">Ahora es {roleLabel(profile.clubRole, vocab).toLowerCase()}.</strong>{" "}
        Como ya no entrena, su ficha no aparece en la lista ni al tomar asistencia.
      </Callout>
    )
  }
  return (
    <Callout action={<RestoreButton athleteId={profile.id} person={profile.name} />}>
      <strong className="font-semibold">Se dio de baja el {formatInClubZone(archivedAt, { day: "numeric", month: "long", year: "numeric" }, timeZone)}.</strong>{" "}
      No aparece en la lista ni puede marcar asistencia. Sus pagos siguen en los reportes.
    </Callout>
  )
}

/** Lo que debe y lo que ya transfirió, con el botón para resolverlo. */
function PaymentNotices({ profile, summary, today, timeZone, lastReminder, canCharge, canRequest }: {
  profile: AthleteProfile
  summary: AthleteListItem
  today: string
  timeZone: string
  lastReminder?: LastReminder
  canCharge: boolean
  canRequest: boolean
}) {
  const { payStatus, debt, transfer, dueOn, billingDay } = summary
  // Vienen del más nuevo al más viejo.
  const overdue = profile.payments.filter((p) => p.status === "overdue")
  const oldest = overdue.at(-1)
  const ago = (ymd: string) => plural(daysBetweenYmd(ymd, today), "día", "días")

  return (
    <>
      {payStatus === "overdue" && (
        <Callout
          tone="danger"
          action={canRequest && profile.email && <RequestPaymentButton athleteId={profile.id} person={profile.name} debt={debt} lastReminder={lastReminder} />}
        >
          {overdue.length > 1 && oldest ? (
            <><strong className="font-semibold">Debe {formatMoney(debt)} de {overdue.length} pagos.</strong> El más antiguo venció hace {ago(oldest.due_date)}.</>
          ) : oldest ? (
            <>
              <strong className="font-semibold">Debe {formatMoney(debt)}{oldest.period_start && ` de ${formatDay(oldest.period_start, { month: "long" })}`}.</strong>{" "}
              Venció hace {ago(oldest.due_date)}.
            </>
          ) : (
            <>
              <strong className="font-semibold">Debe {formatMoney(debt)}.</strong>
              {dueOn && ` Le tocaba pagar el ${formatDay(dueOn, { day: "numeric", month: "long" })} y su cuota todavía no se emite.`}
            </>
          )}
          {lastReminder && ` Último cobro enviado ${reminderAge(lastReminder.sentAt, timeZone)}.`}
        </Callout>
      )}
      {transfer && (
        <Callout action={canCharge && <ValidateTransferButton payment={transfer} person={profile.name} billingDay={billingDay} />}>
          <strong className="font-semibold">Avisó que transfirió {formatMoney(transfer.amount)}.</strong> Falta confirmar que llegó.
        </Callout>
      )}
    </>
  )
}
