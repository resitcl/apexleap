export const dynamic = "force-dynamic"

import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getAthletePortal } from "@/lib/actions/dashboard"
import type { OnboardingData } from "@/lib/athlete-enrollment-shared"
import { getOnboardingData, getMyRosters, getMyMatches } from "@/lib/actions/athlete-enrollment"
import { getClubId, getClubSportType, getUserRole, resolveCurrentAthleteIdInClub } from "@/lib/actions/club-context"
import { getClubSettings } from "@/lib/actions/settings"
import { getMediaItems } from "@/lib/actions/media"
import { createAdminClient } from "@/lib/supabase/admin"
import { tournamentIdIn } from "@/lib/smoothcomp"
import { getSportConfig, lastDayOf, parseTournamentHistory } from "@/lib/sport-fields"
import { getSportVocab } from "@/lib/sport-vocab"
import { addDaysYmd, formatInClubZone, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { hasCheckInCode } from "@/lib/attendance/check-in"
import { isBjj } from "@/lib/belt-progression"
import { formatDay } from "@/lib/format"
import { getMyBeltStatus } from "@/lib/graduations"
import { effectiveMediaDay } from "@/lib/media-archive"
import { AthleteOnboardingWizard } from "@/components/athlete/AthleteOnboardingWizard"
import { AthleteProfileOnboardingWrapper } from "@/components/athlete/AthleteProfileOnboardingWrapper"
import { PlatformTourWizard } from "@/components/athlete/PlatformTourWizard"
import { EnrollmentRequestWizard, PendingApprovalScreen, RejectedScreen } from "@/components/athlete/EnrollmentRequestWizard"
import { PendingAdminPaymentScreen } from "@/components/athlete/PendingAdminPaymentScreen"
import { ActionCard } from "@/components/athlete/ActionCard"
import { AthleteIdentity } from "@/components/athlete/AthleteIdentity"
import { DateRow } from "@/components/athlete/DateRow"
import { PlanStatusCard, type OwedPayment } from "@/components/athlete/PlanStatusCard"
import { classNoun, getUpcomingClasses, getUpcomingEvents } from "@/components/athlete/agenda"
import { longDay } from "@/components/calendar/format"
import type { MediaItem } from "@/components/media/media"
import { ScanButton } from "@/components/check-in/ScanButton"
import { PageHeader } from "@/components/shell/PageHeader"
import { UpcomingTournaments, UpcomingTournamentsSkeleton } from "@/components/tournaments/UpcomingTournaments"
import { Button } from "@/components/ui/button"
import { Callout, EmptyState, Page, Panel } from "@/components/ui/page-kit"

export const metadata = { title: "Inicio" }

const MAX_EVENTS = 4
/** Días en que lo último publicado se anuncia como nuevo. */
const NEW_CONTENT_DAYS = 30
/** Días en que se pregunta cómo le fue en un campeonato al que marcó que iba. */
const ASK_RESULT_DAYS = 30
const CONTENT_TYPE: Record<string, string> = { video: "Video", photo: "Foto", document: "Documento" }

/** «hoy», «mañana», «el jueves» o, si cae en el mismo día de la otra semana, «el próximo jueves». */
function dayName(date: string, today: string) {
  if (date === today) return "hoy"
  if (date === addDaysYmd(today, 1)) return "mañana"
  return `el ${date === addDaysYmd(today, 7) ? "próximo " : ""}${formatDay(date, { weekday: "long" })}`
}

/** Las citaciones y los partidos vienen del más nuevo al más antiguo: el próximo es el último que falta. */
const nextOf = <T,>(rows: T[], isUpcoming: (row: T) => boolean) => rows.filter(isUpcoming).at(-1)

function PortalNotice({ title, description }: { title: string; description: string }) {
  return (
    <Page>
      <PageHeader />
      <EmptyState
        title={title}
        description={description}
        action={<Button asChild variant="outline"><Link href="/dashboard/athlete">Reintentar</Link></Button>}
      />
    </Page>
  )
}

/** Lo que muestra el inicio de quien ya tiene su plan. */
async function loadHome() {
  const [clubId, athleteId, timeZone, sportType] = await Promise.all([
    getClubId(), resolveCurrentAthleteIdInClub(), getClubTimeZone(), getClubSportType(),
  ])
  const today = todayYmd(timeZone)
  const { isTeamSport } = getSportVocab(sportType)

  const [portal, owed, week, agenda, media, rosters, matches, belt, canScan] = await Promise.all([
    getAthletePortal().catch((e) => {
      console.error("[portal] no se pudo cargar el inicio:", e)
      return null
    }),
    athleteId
      ? createAdminClient()
          .from("payments")
          .select("id, plan_id, concept, amount, status, due_date, period_start, payment_method")
          .eq("club_id", clubId)
          .eq("athlete_id", athleteId)
          .in("status", ["pending", "overdue"])
          .order("due_date")
      : { data: [], error: null },
    getUpcomingClasses(today, 8).catch(() => []),
    getUpcomingEvents(today).catch(() => []),
    getMediaItems({ page: 1, limit: 1, visibilityIn: ["public", "members"] })
      .then((r) => (r.items[0] ?? null) as MediaItem | null)
      .catch(() => null),
    isTeamSport ? getMyRosters().catch(() => []) : [],
    isTeamSport ? getMyMatches().catch(() => []) : [],
    isBjj(sportType)
      ? getMyBeltStatus().catch((e) => {
          console.error("[portal] no se pudo calcular el progreso:", e)
          return null
        })
      : null,
    hasCheckInCode(clubId).catch(() => false),
  ])
  return { timeZone, today, portal, owed, week, agenda, media, rosters, matches, belt, canScan }
}

export default async function AthletePage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const role = await getUserRole().catch(() => 'athlete' as const)
  // Se pide a la vez que el estado de su inscripción: casi siempre ya está inscrito, y así no espera lo uno para lo otro.
  const home = loadHome()
  home.catch(() => {}) // Si falla y hace falta, el error sale al usarlo.
  let onboardingData: OnboardingData | null = null
  if (role === 'athlete') {
    onboardingData = await getOnboardingData().catch(() => null)
  }

  // Team sports enrollment flow states
  const showEnrollmentRequest = role === 'athlete' && onboardingData?.needsEnrollmentRequest === true
  const showPendingApproval = role === 'athlete' && onboardingData?.isPendingApproval === true
  const showRejected = role === 'athlete' && onboardingData?.isRejected === true

  // Standard onboarding states
  const showPaymentOnboarding = role === 'athlete' && onboardingData?.needsOnboarding === true
  const showProfileOnboarding = role === 'athlete' && onboardingData?.needsProfileOnboarding === true
  const showPlatformTour = role === 'athlete' && onboardingData?.needsPlatformTour === true

  // 0. For team sports: Show enrollment request form (not yet approved)
  if (showEnrollmentRequest && onboardingData) {
    return (
      <EnrollmentRequestWizard
        data={onboardingData}
        sportConfig={getSportConfig(onboardingData.club.sport_type)}
      />
    )
  }

  // 0b. For team sports: Show pending approval screen
  if (showPendingApproval && onboardingData) {
    return <PendingApprovalScreen data={onboardingData} />
  }

  // 0c. For team sports: Show rejected screen
  if (showRejected && onboardingData) {
    return <RejectedScreen data={onboardingData} />
  }

  // Primer pago (transferencia/efectivo): sin acceso al portal hasta que el admin confirme
  const showAwaitingAdminPayment = role === "athlete" && onboardingData?.hasPendingPayment === true
  if (showAwaitingAdminPayment && onboardingData) {
    return <PendingAdminPaymentScreen club={onboardingData.club} planName={onboardingData.pendingPaymentPlanName} />
  }

  // 1. Payment/Plan selection onboarding (approved or non-team sport, no subscription yet)
  if (showPaymentOnboarding && onboardingData) {
    return <AthleteOnboardingWizard data={onboardingData} />
  }

  let sportType: string | null = null
  try {
    const settings = await getClubSettings()
    const s = settings as { sport_type?: string | null }
    sportType = s?.sport_type ?? null
  } catch { /* silent */ }
  const vocab = getSportVocab(sportType)

  // 2. Profile completion onboarding (has subscription, but profile incomplete)
  if (showProfileOnboarding && onboardingData) {
    return (
      <AthleteProfileOnboardingWrapper
        data={onboardingData}
        sportConfig={getSportConfig(onboardingData.club.sport_type)}
      />
    )
  }

  // 3. Platform tour (profile complete, but tour not done)
  if (showPlatformTour && onboardingData) {
    return <PlatformTourWizard data={onboardingData} isTeamSport={onboardingData.isTeamSport} />
  }

  const { timeZone, today, portal, owed, week, agenda, media, rosters, matches, belt, canScan } = await home
  if (!portal) {
    return <PortalNotice title="No pudimos cargar tu inicio" description="Vuelve a intentarlo en unos minutos." />
  }
  if (!portal.athlete) {
    return (
      <PortalNotice
        title="No encontramos tu perfil"
        description="Si acabas de pagar, puede que el pago todavía se esté procesando. Espera unos minutos y vuelve a intentarlo."
      />
    )
  }

  const athlete = portal.athlete as {
    id: string
    name: string | null
    jersey_number?: number | null
    technical_meta?: Record<string, unknown> | null
    subscriptions?: { status: string; end_date: string | null; plans: { id: string; name: string; price: number; billing_cycle: string } | null }[]
    documents?: { name: string; status: string; expiry_date: string | null }[]
  }
  type Match = { id: string; opponent: string | null; match_date: string; is_home: boolean; status: string; location: string | null }

  const { isTeamSport } = vocab
  // Sin esta lista no se puede decir que el plan está al día: mejor la pantalla de error.
  if (owed.error) throw new Error(owed.error.message)

  const expiredDocs = (athlete.documents ?? []).filter((d) => d.status === "expired" || (d.expiry_date && d.expiry_date < today))

  const noun = classNoun(vocab.session)
  const now = formatInClubZone(new Date(), { hour: "2-digit", minute: "2-digit" }, timeZone)
  const nextClass = week
    .flatMap(({ date, classes }) => classes.map((c) => ({ ...c, date, start: c.start_time.slice(0, 5) })))
    .find((c) => c.date > today || c.start > now)

  const nextRoster = nextOf(rosters, (r) => r.rosters!.match_date >= today)
  const nextMatch = nextOf(matches as Match[], (m) => m.match_date >= today && m.status !== "finished")

  const tournaments = isBjj(sportType) ? parseTournamentHistory(athlete.technical_meta) : []
  const unanswered = tournaments.find((t) => {
    const ended = lastDayOf(t)
    return t.url && ended && ended < today && ended >= addDaysYmd(today, -ASK_RESULT_DAYS) && !t.results?.length
  })

  // En jiu-jitsu, los campeonatos a los que va la academia se ven junto a los demás campeonatos, no entre los eventos.
  const isTournament = (e: (typeof agenda)[number]) => isBjj(sportType) && !!e.href
  const events = agenda.filter((e) => !isTournament(e))

  const publishedOn = media && effectiveMediaDay(media)
  const firstName = athlete.name?.trim().split(/\s+/)[0]

  return (
    <Page
      stage={
        <>
          {canScan && <ScanButton className="w-full sm:w-auto sm:self-start" />}
          <AthleteIdentity
            sportType={sportType}
            isTeamSport={isTeamSport}
            technicalMeta={athlete.technical_meta ?? null}
            jerseyNumber={athlete.jersey_number ?? null}
            progress={belt?.progress}
            noun={noun}
            thisMonth={portal.monthCheckIns}
            perWeek={portal.perWeek}
          />
        </>
      }
    >
      <PageHeader title={firstName ? `Hola, ${firstName}` : undefined} />

      {/* En computador, dos columnas. En celular, una sola en que los eventos van después del contenido. */}
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <PlanStatusCard
            subscription={athlete.subscriptions?.find((s) => s.status === "active") ?? null}
            owed={(owed.data ?? []) as OwedPayment[]}
            today={today}
          />

          {expiredDocs.length > 0 && (
            <Callout
              action={<Button asChild variant="outline"><Link href="/dashboard/athlete/documents">Ver documentos</Link></Button>}
            >
              {expiredDocs.length === 1 ? `Tu documento «${expiredDocs[0].name}» está vencido.` : `Tienes ${expiredDocs.length} documentos vencidos.`}
            </Callout>
          )}

          {unanswered && (
            <ActionCard
              label="Tu último campeonato"
              title={`¿Cómo te fue en ${unanswered.event_name}?`}
              action={<Button asChild variant="outline"><Link href="/dashboard/athlete/logros">Agregar resultado</Link></Button>}
            />
          )}

          {nextRoster && (
            <ActionCard
              label="Próxima citación"
              title={nextRoster.rosters!.name}
              detail={[
                longDay(nextRoster.rosters!.match_date),
                nextRoster.number && `número ${nextRoster.number}`,
                nextRoster.position,
                nextRoster.is_captain && "capitán",
              ].filter(Boolean).join(", ")}
              action={<Button asChild variant="outline"><Link href={`/dashboard/athlete/rosters/${nextRoster.rosters!.id}`}>Ver</Link></Button>}
            />
          )}
          {nextMatch && (
            <ActionCard
              label="Próximo partido"
              title={`Contra ${nextMatch.opponent ?? "rival por definir"}`}
              detail={[longDay(nextMatch.match_date), nextMatch.is_home ? "de local" : "de visita", nextMatch.location].filter(Boolean).join(", ")}
              action={<Button asChild variant="outline"><Link href={`/dashboard/matches/${nextMatch.id}`}>Ver</Link></Button>}
            />
          )}
          {nextClass && (
            <ActionCard
              label={noun.next}
              title={`${nextClass.name}, ${dayName(nextClass.date, today)} a las ${nextClass.start}`}
              detail={nextClass.venues?.name}
              action={<Button asChild variant="outline"><Link href="/dashboard/athlete/schedule">Horarios</Link></Button>}
            />
          )}

          {events.length > 0 && (
            <Panel
              flush
              title="Próximos eventos"
              aside={events.length > MAX_EVENTS && (
                <Button asChild variant="ghost" size="sm" className="-mr-2">
                  <Link href="/dashboard/athlete/schedule">Ver todos</Link>
                </Button>
              )}
              className="max-lg:order-1"
            >
              <ul>
                {events.slice(0, MAX_EVENTS).map((e) => <DateRow key={e.id} date={e.date} title={e.name} detail={e.detail} aside={e.time} />)}
              </ul>
            </Panel>
          )}
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {media && publishedOn && (
            <ActionCard
              label={publishedOn >= addDaysYmd(today, -NEW_CONTENT_DAYS) ? "Contenido nuevo" : "Último contenido"}
              title={media.title}
              detail={`${CONTENT_TYPE[media.type] ?? "Contenido"} del ${formatDay(publishedOn, { day: "numeric", month: "long" })}`}
              action={media.url && (
                <Button asChild variant="outline"><a href={media.url} target="_blank" rel="noopener noreferrer">Ver</a></Button>
              )}
            />
          )}

          {isBjj(sportType) && (
            <Suspense fallback={<UpcomingTournamentsSkeleton className="max-lg:order-2" />}>
              <UpcomingTournaments
                today={today}
                going={new Set(tournaments.map((t) => tournamentIdIn(t.url)))}
                picked={agenda.filter(isTournament)}
                className="max-lg:order-2"
              />
            </Suspense>
          )}
        </div>
      </div>
    </Page>
  )
}
