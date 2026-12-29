export const dynamic = "force-dynamic"

import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getAthletePortal } from "@/lib/actions/dashboard"
import type { OnboardingData } from "@/lib/athlete-enrollment-shared"
import { getOnboardingData, getMyRosters, getMyMatches } from "@/lib/actions/athlete-enrollment"
import { getUserRole } from "@/lib/actions/club-context"
import { getClubSettings } from "@/lib/actions/settings"
import { getSportConfig } from "@/lib/sport-fields"
import { getSportVocab } from "@/lib/sport-vocab"
import { getEvents } from "@/lib/actions/events"
import { getMediaItems } from "@/lib/actions/media"
import { SmoothcompEventsWidget, SmoothcompEventsSkeleton } from "@/components/athlete/SmoothcompEventsWidget"
import { AthleteOnboardingWizard } from "@/components/athlete/AthleteOnboardingWizard"
import { AthleteProfileOnboardingWrapper } from "@/components/athlete/AthleteProfileOnboardingWrapper"
import { PlatformTourWizard } from "@/components/athlete/PlatformTourWizard"
import { EnrollmentRequestWizard, PendingApprovalScreen, RejectedScreen } from "@/components/athlete/EnrollmentRequestWizard"
import { PendingAdminPaymentScreen } from "@/components/athlete/PendingAdminPaymentScreen"
import { AthleteDashboardRankCard } from "@/components/athlete/AthleteDashboardRankCard"
import { AthleteBillingAlertBanner } from "@/components/athlete/AthleteBillingAlertBanner"
import { Button } from "@/components/ui/button"
import { nowInTimeZone, ymdFromDate } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import {
  Calendar, AlertTriangle, Trophy, FileText,
  CreditCard, Clock, ChevronRight, Swords,
  BarChart3, Shirt, MapPin,
  UserCheck, Wallet, Zap, CheckCircle2,
} from "lucide-react"

export default async function AthletePage({ searchParams }: { searchParams?: Promise<{ range?: string }> }) {
  const resolvedParams = await searchParams
  const attendanceRange = resolvedParams?.range === '6m' ? '6m' : '8w'
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const role = await getUserRole().catch(() => 'athlete' as const)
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
    return (
      <PendingAdminPaymentScreen
        clubName={onboardingData.club.name}
        primaryColor={onboardingData.club.primary_color}
        logoUrl={onboardingData.club.logo_url}
        planName={onboardingData.pendingPaymentPlanName}
      />
    )
  }

  // 1. Payment/Plan selection onboarding (approved or non-team sport, no subscription yet)
  if (showPaymentOnboarding && onboardingData) {
    return (
      <AthleteOnboardingWizard
        data={onboardingData}
        sportConfig={getSportConfig(onboardingData.club.sport_type)}
      />
    )
  }

  let sportType:     string | null = null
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
    const isTeamSport = onboardingData.isTeamSport
    return (
      <PlatformTourWizard
        data={onboardingData}
        isTeamSport={isTeamSport}
      />
    )
  }

  let data: Awaited<ReturnType<typeof getAthletePortal>> | null = null
  let error = ""

  try {
    data = await getAthletePortal()
  } catch (e) {
    error = e instanceof Error ? e.message : "Error al cargar"
  }

  if (error || !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">{error || "Sin datos"}</p>
      </div>
    )
  }

  const { athlete, sessions, monthCheckIns, weeklyCheckIns, upcomingComps } = data
  // Reloj del club: en el servidor (UTC) el saludo y la fecha salían corridos 3–4 horas.
  const today = nowInTimeZone(await getClubTimeZone())
  const todayIso = ymdFromDate(today)
  
  let upcomingClubEvents: Awaited<ReturnType<typeof getEvents>> = []
  try {
    const allEvents = await getEvents({ from: todayIso })
    upcomingClubEvents = allEvents.filter((e) => e.is_visible_to_athletes !== false).slice(0, 3)
  } catch { /* silent */ }

  type MediaHubItem = {
    id: string
    title: string
    type: string
    category: string | null
    media_date: string | null
    created_at: string
    url: string
  }
  let latestMedia: MediaHubItem | null = null
  try {
    const mediaResult = await getMediaItems({ page: 1, limit: 1, visibilityIn: ['public', 'members'] })
    const firstMedia = (mediaResult?.items?.[0] ?? null) as MediaHubItem | null
    latestMedia = firstMedia
  } catch { /* silent */ }

  const todayDate = today.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })
  const hour = today.getHours()
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches"

  if (!athlete) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <p className="text-muted-foreground">No se encontró tu perfil de atleta.</p>
        <p className="text-xs text-muted-foreground">Esto puede ocurrir si el pago aún está siendo procesado.</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/athlete">Reintentar</Link>
        </Button>
      </div>
    )
  }

  type Payment = { id: string; concept: string; amount: number; status: string; due_date: string | null; paid_at: string | null }
  type Subscription = { id: string; status: string; start_date: string | null; end_date: string | null; plans: { id: string; name: string; price: number; billing_cycle: string } | null }
  type Document = { id: string; name: string; status: string; expiry_date: string | null }

  const payments = (athlete as { payments?: Payment[] }).payments ?? []
  const subscriptions = (athlete as { subscriptions?: Subscription[] }).subscriptions ?? []
  const documents = (athlete as { documents?: Document[] }).documents ?? []

  const activeSub = subscriptions.find((s) => s.status === "active")
  const pendingPayments = payments.filter((p) => p.status === "pending" || p.status === "overdue")
  const overduePayments = payments.filter((p) => p.status === "overdue")
  const totalOverdue = overduePayments.reduce((sum, p) => sum + Number(p.amount), 0)
  const expiredDocs = documents.filter((d) => d.status === "expired" || (d.expiry_date && d.expiry_date < todayIso))

  const daysUntilExpiry = activeSub?.end_date
    ? Math.ceil((new Date(activeSub.end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null

  // Team sport data
  const isTeamSport = vocab.isTeamSport
  let myRosters: Awaited<ReturnType<typeof getMyRosters>> = []
  let myMatches: Awaited<ReturnType<typeof getMyMatches>> = []
  if (isTeamSport) {
    try { myRosters = await getMyRosters() } catch { /* silent */ }
    try { myMatches = await getMyMatches() } catch { /* silent */ }
  }

  type TeamMatch = { id: string; opponent: string | null; match_date: string; is_home: boolean; home_score: number | null; away_score: number | null; status: string; location: string | null }
  const typedMatches = myMatches as unknown as TeamMatch[]
  const finishedMatches = typedMatches.filter((m) => m.status === "finished")
  const teamWins = finishedMatches.filter((m) => { const o = m.is_home ? m.home_score : m.away_score; const t = m.is_home ? m.away_score : m.home_score; return o !== null && t !== null && o > t }).length
  const teamDraws = finishedMatches.filter((m) => m.home_score !== null && m.home_score === m.away_score).length
  const teamLosses = finishedMatches.length - teamWins - teamDraws

  const todayStr = todayIso
  const nextRoster = myRosters.find((r) => r.rosters!.match_date >= todayStr)
  const nextMatch = typedMatches.find((m) => m.match_date >= todayStr && m.status !== "finished")

  // ─── Computed helpers ─────────────────────────────────────────────────────
  const techMeta = (athlete as { technical_meta?: Record<string, unknown> | null }).technical_meta ?? {}
  const weekMax  = Math.max(...weeklyCheckIns, 1)
  const weekTotal  = weeklyCheckIns.reduce((a, b) => a + b, 0)
  const weekAvg    = weekTotal > 0 ? (weekTotal / 8).toFixed(1) : '0'
  const sessionsPluralEs: Record<string, string> = {
    Clase: "clases",
    Entrenamiento: "entrenamientos",
    Sesión: "sesiones",
    WOD: "WOD",
  }
  const sessionKpiSubtitle = `${sessionsPluralEs[vocab.session] ?? `${vocab.session.toLowerCase()}s`} por semana`
  const firstName  = athlete.name?.split(' ')[0] ?? ''
  void sessions // used for potential future features

  const beltLevel = (techMeta?.belt as string | undefined) ?? null
  const preferredPosition =
    (typeof techMeta?.position === 'string' && techMeta.position.trim()) ||
    (typeof techMeta?.preferred_positions === 'string' && techMeta.preferred_positions.trim()) ||
    null
  const jerseyNumber = (athlete as { jersey_number?: number | null }).jersey_number ?? null

  return (
    <div className="space-y-4 pb-12 pt-1">

      {/* ── GREETING ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-2">
        <div>
          <h1 className="text-2xl font-semibold leading-tight">
            {greeting}, <span className="text-primary">{firstName}.</span>
          </h1>
          <p className="text-base text-muted-foreground mt-2 font-medium">
            {upcomingComps.length > 0
              ? (() => {
                  const next = upcomingComps[0]
                  const daysToComp = Math.ceil((new Date(next.start_date + 'T12:00:00').getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                  return `Tus métricas van en alza. ${daysToComp} días para ${next.name}.`
                })()
              : 'Tus métricas de rendimiento están activas.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 text-xs font-semibold text-muted-foreground shrink-0 border border-border rounded-lg px-4 py-3 bg-card backdrop-blur-sm transition-colors hover:bg-accent">
          <Calendar className="w-4 h-4 text-primary" />
          <span>{todayDate}</span>
        </div>
      </div>

      {/* ── ALERTS ── */}
      <AthleteBillingAlertBanner
        overdueCount={overduePayments.length}
        totalOverdue={totalOverdue}
        hasActiveSubscription={!!activeSub}
        daysUntilExpiry={daysUntilExpiry}
      />
      {expiredDocs.length > 0 && (
        <Link href="/dashboard/athlete/documents" className="block group">
          <div className="rounded-xl bg-warning-soft border border-warning/30 p-4 flex items-center gap-4 hover:bg-warning-soft transition-colors">
            <div className="w-9 h-9 rounded-lg bg-warning-soft flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-warning" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-warning">
                {expiredDocs.length} documento{expiredDocs.length > 1 ? 's' : ''} por renovar
              </p>
              <p className="text-xs text-warning font-medium">
                {expiredDocs[0]?.name}{expiredDocs.length > 1 ? ` y ${expiredDocs.length - 1} más` : ''}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-warning group-hover:translate-x-0.5 transition-transform shrink-0" />
          </div>
        </Link>
      )}

      {/* ── KPI ROW: 4 cards + RANK card (estructura Stitch) ── */}
      <div className="flex flex-col lg:flex-row gap-4 lg:items-stretch">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 flex-1">

        {/* CHECK-INS */}
        <Link href="/dashboard/athlete/attendance" className="block">
          <div className="rounded-xl bg-card p-5 sm:p-6 border border-border hover:bg-accent transition-colors h-full flex flex-col justify-between group">
            <div className="flex items-center gap-2 mb-6 sm:gap-3">
              <UserCheck className="w-4 h-4 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
              <p className="text-xs font-semibold text-muted-foreground">Asistencias</p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-primary leading-tight">{monthCheckIns}</p>
              <p className="text-sm text-muted-foreground mt-2.5 font-medium">Este mes</p>
            </div>
          </div>
        </Link>

        {/* PAYMENTS / SUBSCRIPTION */}
        <Link href="/dashboard/athlete/payments" className="block">
          <div className="rounded-xl bg-card p-5 sm:p-6 border border-border hover:bg-accent transition-colors h-full flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-6 sm:gap-3">
              <Wallet className="w-4 h-4 shrink-0 text-muted-foreground" />
              <p className="text-xs font-semibold text-muted-foreground">Suscripción</p>
            </div>
            <div>
              {activeSub ? (
                <>
                  {/* Ojo con el orden: `<= 0` debe evaluarse antes que `<= 7`, si no una
                      suscripción vencida se pintaba ámbar («por vencer») en vez de roja. */}
                  <p className={`text-2xl font-semibold leading-tight ${
                    daysUntilExpiry !== null && daysUntilExpiry <= 0 ? 'text-danger' :
                    daysUntilExpiry !== null && daysUntilExpiry <= 7 ? 'text-warning' :
                    'text-success'
                  }`}>
                    {daysUntilExpiry !== null ? (
                      daysUntilExpiry <= 0 ? 'Vencida' : `${daysUntilExpiry}d`
                    ) : 'Activa'}
                  </p>
                  <p className="text-sm mt-2.5 font-medium text-muted-foreground">
                    {daysUntilExpiry !== null && daysUntilExpiry > 0 
                      ? `Vigente hasta ${new Date(activeSub.end_date!).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}`
                      : daysUntilExpiry !== null && daysUntilExpiry <= 0 
                        ? 'Renovar ahora'
                        : activeSub.plans?.name ?? 'Plan activo'
                    }
                  </p>
                </>
              ) : (
                <>
                  <p className="text-2xl font-semibold leading-tight text-muted-foreground">
                    Sin plan
                  </p>
                  <p className="text-sm mt-2.5 font-medium text-muted-foreground">
                    Contacta al admin
                  </p>
                </>
              )}
            </div>
          </div>
        </Link>

        {/* SESSIONS */}
        <Link href="/dashboard/athlete/schedule" className="block">
          <div className="rounded-xl bg-card p-5 sm:p-6 border border-border hover:bg-accent transition-colors h-full flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-6 sm:gap-3">
              <Zap className="w-4 h-4 shrink-0 text-muted-foreground" />
              <p className="text-xs font-semibold text-muted-foreground">Promedio</p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-foreground leading-tight">{weekAvg}</p>
              <p className="text-sm text-muted-foreground mt-2.5 font-medium">{sessionKpiSubtitle}</p>
            </div>
          </div>
        </Link>

        {/* DOCUMENTS */}
        <Link href="/dashboard/athlete/documents" className="block">
          <div className="rounded-xl bg-card p-5 sm:p-6 border border-border hover:bg-accent transition-colors h-full flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-6 sm:gap-3">
              <FileText className="w-4 h-4 shrink-0 text-muted-foreground" />
              <p className="text-xs font-semibold text-muted-foreground">Documentos</p>
            </div>
            <div>
              <p className={`text-2xl font-semibold leading-tight ${expiredDocs.length > 0 ? 'text-warning' : 'text-foreground'}`}>
                {expiredDocs.length > 0 ? expiredDocs.length : 'Al día'}
              </p>
              <p className="text-sm mt-2.5 font-medium flex items-center gap-1.5">
                {expiredDocs.length > 0
                  ? <span className="text-muted-foreground">{expiredDocs.length} por renovar</span>
                  : <><CheckCircle2 className="w-4 h-4 text-success" /><span className="text-success">Verificados</span></>
                }
              </p>
            </div>
          </div>
        </Link>

        </div>

        <AthleteDashboardRankCard
          sportType={sportType}
          beltLevel={beltLevel}
          stripesRaw={techMeta?.stripes}
          jerseyNumber={jerseyNumber}
          preferredPosition={preferredPosition}
        />
      </div>

      <div className="grid lg:grid-cols-5 gap-4 items-start pb-8">
      {/* ── LEFT COLUMN (3/5): Media HUB + Attendance + Events ── */}
      <div className="space-y-4 lg:col-span-3">
          {/* ÚLTIMO CONTENIDO MEDIA HUB */}
          <div className="rounded-xl bg-card p-6 border border-border">
            <div className="flex items-center justify-between mb-4">
              <p className="text-2xl font-semibold">Último contenido</p>
              <span className="text-xs font-semibold text-primary">Media HUB</span>
            </div>
            {latestMedia ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold leading-snug">{latestMedia.title}</p>
                <p className="text-xs text-muted-foreground font-medium">
                  {(latestMedia.type ?? 'contenido').toUpperCase()}
                  {latestMedia.category ? ` · ${latestMedia.category}` : ''}
                  {' · '}
                  {new Date(
                    latestMedia.media_date
                      ? `${latestMedia.media_date}T12:00:00`
                      : latestMedia.created_at
                  ).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {latestMedia.url && (
                    <a href={latestMedia.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary font-semibold inline-flex items-center gap-1 hover:gap-2 transition-colors">
                      Abrir contenido <ChevronRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <Link href="/dashboard/athlete/content" className="text-xs text-primary font-semibold inline-flex items-center gap-1 hover:gap-2 transition-colors">
                    Ver Media HUB <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground font-medium">Aún no hay contenido publicado en el Media HUB.</p>
                <Link href="/dashboard/athlete/content" className="text-xs text-primary font-semibold inline-flex items-center gap-1 hover:gap-2 transition-colors">
                  Ir al Media HUB <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* ATTENDANCE TRENDS */}
        <div className="rounded-xl bg-card p-6 md:p-8 border border-border">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
            <div>
              <p className="text-2xl font-semibold">Tendencia de asistencia</p>
              <p className="text-sm text-muted-foreground font-medium mt-1.5">
                {attendanceRange === '6m'
                  ? 'Intensidad de asistencia en los últimos 6 meses'
                  : 'Intensidad de asistencia en las últimas 8 semanas'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg overflow-hidden border border-border bg-muted/50">
                <Link
                  href="?range=8w"
                  className={`px-4 py-2.5 text-xs font-semibold transition-colors ${attendanceRange === '8w' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-muted-foreground hover:bg-accent'}`}
                >
                  8 semanas
                </Link>
                <Link
                  href="?range=6m"
                  className={`px-4 py-2.5 text-xs font-semibold transition-colors ${attendanceRange === '6m' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-muted-foreground hover:bg-accent'}`}
                >
                  6 meses
                </Link>
              </div>
            </div>
          </div>

          <div className="flex items-end gap-2 h-32">
            {weeklyCheckIns.map((count, i) => {
              const heightPct = weekMax > 0 ? Math.max((count / weekMax) * 100, count > 0 ? 10 : 0) : 0
              const isCurrentWeek = i === weeklyCheckIns.length - 1
              const label = attendanceRange === '6m' ? `M${i + 1}` : `S${i + 1}`
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  {count > 0 && (
                    <span className="text-xs font-semibold text-muted-foreground leading-tight">{count}</span>
                  )}
                  <div className="w-full flex items-end" style={{ height: '100px' }}>
                    <div
                      className="w-full rounded-sm transition-colors duration-500"
                      style={{
                        height: heightPct > 0 ? `${heightPct}%` : '3px',
                        backgroundColor: isCurrentWeek ? '#34d399' : heightPct > 0 ? 'rgba(52,211,153,0.25)' : 'rgba(255,255,255,0.06)',
                      }}
                    />
                  </div>
                  <span className={`text-xs font-semibold leading-tight ${isCurrentWeek ? 'text-primary' : 'text-muted-foreground'}`}>
                    {label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* PRÓXIMOS EVENTOS DEL CLUB */}
        <div className="rounded-xl bg-card p-6 border border-border flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <p className="text-2xl font-semibold">Próximos Eventos</p>
            <Calendar className="w-5 h-5 text-primary" />
          </div>
          
          {upcomingClubEvents.length > 0 ? (
            <div className="space-y-4">
              {upcomingClubEvents.map((ev) => {
                const evDate = new Date(ev.event_date + 'T12:00:00')
                return (
                  <div key={ev.id} className="flex gap-4">
                    <div className="w-12 h-12 rounded-lg bg-muted/50 border border-border flex flex-col items-center justify-center shrink-0">
                      <span className="text-xs font-semibold text-muted-foreground leading-tight">{evDate.toLocaleDateString('es-CL', { month: 'short' })}</span>
                      <span className="text-sm font-semibold text-foreground leading-tight mt-0.5">{evDate.getDate()}</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold leading-snug">{ev.name}</p>
                      <p className="text-xs text-muted-foreground font-medium mt-1 flex flex-wrap gap-2">
                        {ev.start_time && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{ev.start_time.slice(0, 5)} {ev.end_time ? `- ${ev.end_time.slice(0, 5)}` : ''}</span>}
                      </p>
                      {ev.event_type && (
                        <span className="inline-block mt-1.5 text-xs font-semibold px-2 py-0.5 rounded-md bg-primary-soft text-primary">
                          {ev.event_type}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground font-medium py-4">No hay eventos próximos en el calendario.</p>
          )}
          
          <Link href="/dashboard/calendar" className="mt-auto pt-4 text-xs text-primary font-semibold inline-flex items-center gap-1 hover:gap-2 transition-colors">
            Ver calendario completo <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* ── RIGHT COLUMN (2/5): TORNEOS EN CHILE ── */}
      {(upcomingComps.length > 0 || sportType === 'Jiu-Jitsu') && (
        <div className="rounded-xl bg-card p-6 border border-border flex flex-col lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <p className="text-2xl font-semibold">
                {sportType === 'Jiu-Jitsu' ? 'Torneos en Chile' : vocab.competitions}
              </p>
              <Trophy className="w-5 h-5 text-primary" />
            </div>

            <div className="flex-1 overflow-hidden">
              {upcomingComps.length > 0 && (
                <div className="space-y-0">
                  {upcomingComps.slice(0, 3).map((c) => {
                    const compDate = new Date(c.start_date + 'T12:00:00')
                    const daysTo = Math.ceil((compDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                    return (
                      <div key={c.id} className="py-2.5 border-b border-border last:border-0 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary-soft flex flex-col items-center justify-center shrink-0">
                          <span className="text-xs font-semibold text-primary leading-tight">
                            {compDate.toLocaleDateString('es-CL', { month: 'short' })}
                          </span>
                          <span className="text-sm font-semibold text-primary leading-tight">{compDate.getDate()}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold leading-snug truncate">{c.name}</p>
                          <p className="text-xs text-muted-foreground font-medium mt-0.5 flex items-center gap-2">
                            {c.location && <span className="flex items-center gap-1 truncate"><MapPin className="w-3 h-3" />{c.location}</span>}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-primary shrink-0">{daysTo}D</span>
                      </div>
                    )
                  })}
                </div>
              )}

              {sportType === 'Jiu-Jitsu' && (
                <Suspense fallback={<SmoothcompEventsSkeleton />}>
                  <SmoothcompEventsWidget />
                </Suspense>
              )}
            </div>

            <Link href="/dashboard/competitions" className="mt-auto pt-3 text-xs text-primary font-semibold inline-flex items-center gap-1 hover:gap-2 transition-colors">
              Ver todos <ChevronRight className="w-3.5 h-3.5" />
            </Link>
        </div>
      )}
      </div>

      {/* ── TEAM SPORT WIDGETS ── */}
      {isTeamSport && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-card p-5 border border-border">
            <p className="text-xs font-semibold text-muted-foreground flex items-center gap-2 mb-4">
              <Swords className="w-3.5 h-3.5" /> Próximo Partido
            </p>
            {nextMatch ? (
              <div>
                <p className="text-2xl font-semibold leading-tight">vs. {nextMatch.opponent ?? 'Por definir'}</p>
                <p className="text-sm text-muted-foreground mt-2 flex items-center gap-2 flex-wrap font-medium">
                  <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />
                    {new Date(nextMatch.match_date + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'long' })}
                  </span>
                  <span className="text-xs bg-primary-soft text-primary px-2 py-0.5 rounded-md font-semibold">{nextMatch.is_home ? 'Local' : 'Visita'}</span>
                </p>
                {nextMatch.location && <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {nextMatch.location}</p>}
                <Link href="/dashboard/athlete/matches" className="mt-4 inline-flex items-center gap-1 text-sm text-primary font-semibold hover:gap-2 transition-colors">
                  Ver historial <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground font-medium">No hay partidos programados.</p>
            )}
          </div>
          <div className="rounded-xl bg-card p-5 border border-border">
            <p className="text-xs font-semibold text-muted-foreground flex items-center gap-2 mb-4">
              <BarChart3 className="w-3.5 h-3.5" /> Mi Récord
            </p>
            {finishedMatches.length > 0 ? (
              <div>
                <div className="flex items-center gap-5 mb-4">
                  <div><p className="text-2xl font-semibold text-primary">{teamWins}</p><p className="text-xs font-semibold text-muted-foreground mt-0.5">Victorias</p></div>
                  <div><p className="text-2xl font-semibold text-warning">{teamDraws}</p><p className="text-xs font-semibold text-muted-foreground mt-0.5">Empates</p></div>
                  <div><p className="text-2xl font-semibold text-danger">{teamLosses}</p><p className="text-xs font-semibold text-muted-foreground mt-0.5">Derrotas</p></div>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden flex">
                  {teamWins   > 0 && <div className="bg-primary h-full" style={{ width: `${(teamWins / finishedMatches.length) * 100}%` }} />}
                  {teamDraws  > 0 && <div className="bg-warning h-full" style={{ width: `${(teamDraws / finishedMatches.length) * 100}%` }} />}
                  {teamLosses > 0 && <div className="bg-danger h-full" style={{ width: `${(teamLosses / finishedMatches.length) * 100}%` }} />}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground font-medium">Sin partidos finalizados aún.</p>
            )}
          </div>
        </div>
      )}

      {isTeamSport && nextRoster && (
        <Link href="/dashboard/athlete/rosters" className="block group">
          <div className="rounded-xl bg-primary-soft border border-primary/30 p-4 flex items-center gap-4 hover:bg-primary-soft transition-colors">
            <div className="w-10 h-10 rounded-lg bg-primary-soft flex items-center justify-center shrink-0">
              {nextRoster.number ? <span className="text-base font-semibold text-primary">{nextRoster.number}</span> : <Shirt className="w-5 h-5 text-primary" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">Citado: {nextRoster.rosters!.name}</p>
              <p className="text-xs text-muted-foreground font-medium mt-0.5">
                {new Date(nextRoster.rosters!.match_date + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'long' })}
                {nextRoster.position && ` · ${nextRoster.position}`}
                {nextRoster.is_captain && ' · © Capitán'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-primary group-hover:translate-x-0.5 transition-transform shrink-0" />
          </div>
        </Link>
      )}

      {/* ── PENDING PAYMENTS ── */}
      {pendingPayments.length > 0 && (
        <div className="rounded-xl bg-card p-5 border border-border">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-semibold flex items-center gap-2">
              <CreditCard className={`w-4 h-4 ${pendingPayments.some((p) => p.status === 'overdue') ? 'text-danger' : 'text-warning'}`} /> Pagos Pendientes
            </p>
            <Link href="/dashboard/athlete/payments" className="text-xs text-primary font-semibold inline-flex items-center gap-1 hover:gap-2 transition-colors">
              Ver todos <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-row">
            {pendingPayments.slice(0, 3).map((p) => (
              <div key={p.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${p.status === 'overdue' ? 'bg-danger-soft' : 'bg-warning-soft'}`}>
                    {p.status === 'overdue' ? <AlertTriangle className="w-3.5 h-3.5 text-danger" /> : <Clock className="w-3.5 h-3.5 text-warning" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{p.concept || 'Cuota'}</p>
                    {p.due_date && <p className="text-xs text-muted-foreground mt-0.5">{new Date(p.due_date + 'T12:00:00').toLocaleDateString('es-CL')}</p>}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">${Number(p.amount).toLocaleString('es-CL')}</p>
                  <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${p.status === 'overdue' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'}`}>
                    {p.status === 'overdue' ? 'Vencido' : 'Pendiente'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
