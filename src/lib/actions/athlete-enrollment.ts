'use server'

import { auth, clerkClient } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { getClubId, getClubSportType, getUserRole } from '@/lib/actions/club-context'
import { changeAthleteMeta } from '@/lib/athlete-meta'
import { isBjj, keepRank } from '@/lib/belt-progression'
import {
  calculatePeriodEnd,
  calculateNextPeriodStart,
  getBillingAnchorDay,
  calculatePeriodStartForPayment,
  dayOfMonthFromYmd,
  nowInTimeZone,
  parseYmd,
  todayYmd,
  ymdFromDate,
  type BillingCycle,
} from '@/lib/billing-utils'
import {
  getEnabledPaymentMethodIdsFromClubSettings,
  assertPaymentMethodEnabled,
  subscriptionRequiresPaymentConfirmation,
  isOfflinePaymentMethod,
  ONLINE_GATEWAY_IDS,
} from '@/lib/payment-methods'
import { pickSelfPayCharge } from '@/lib/self-pay'
import { cancelPriorSubscriptions } from '@/lib/subscription-activation'
import { getClubTimeZone } from '@/lib/club-timezone'
import { notifyAdminsPaymentSubmitted } from '@/lib/admin-notifications'
import { createFlowPayment, resolveFlowConfigFromSettings } from '@/lib/flow'
import { createMercadoPagoPreference, resolveMercadoPagoConfigFromSettings } from '@/lib/mercadopago'
import { TRANSFER_RECEIPT_MAX_BYTES } from '@/lib/constants'
import { ilikeExact } from '@/lib/email-match'
import {
  ATHLETE_OVERDUE_HARD_BLOCK_DAYS,
  type AthleteFinancialAccessState,
  type OnboardingAthlete,
  type OnboardingData,
} from '@/lib/athlete-enrollment-shared'

/**
 * Get visible plans for the current club (public-facing, for athlete selection).
 */
export async function getVisiblePlans() {
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('plans')
    .select('id, name, description, price, billing_cycle, session_limit, enrollment_fee, is_visible')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .eq('is_visible', true)
    .order('price', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

/**
 * Check if the current authenticated user has an active subscription in the club.
 */
export async function getMySubscriptionStatus() {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Find athlete by Clerk email
  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) return { hasAthleteProfile: false, hasActiveSubscription: false, athlete: null, subscription: null }

  const { data: athlete } = await supabase
    .from('athletes')
    .select('id, name, email, health_status, status')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (!athlete) return { hasAthleteProfile: false, hasActiveSubscription: false, athlete: null, subscription: null }

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('id, status, start_date, end_date, plans(id, name, price, billing_cycle)')
    .eq('club_id', clubId)
    .eq('athlete_id', athlete.id)
    .eq('status', 'active')
    .maybeSingle()

  return {
    hasAthleteProfile: true,
    hasActiveSubscription: !!subscription,
    athlete,
    subscription,
  }
}

/**
 * Athlete self-enrolls: creates athlete record (if needed) and subscription.
 */
export async function enrollInPlan(planId: string) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Get Clerk user info
  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || email || 'Atleta'

  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  // Validate plan exists and is visible (los planes ocultos no se ofrecen al alumno; sin este
  // filtro se podían contratar igual conociendo su id)
  const { data: plan, error: planErr } = await supabase
    .from('plans')
    .select('id, name, billing_cycle, price')
    .eq('id', planId)
    .eq('club_id', clubId)
    .eq('is_active', true)
    .eq('is_visible', true)
    .single()

  if (planErr || !plan) throw new Error('Plan no encontrado o no disponible')

  // Find or create athlete record
  let { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  // Misma regla que la página /select-plan, pero del lado servidor (la action se puede invocar
  // directo): con suscripción activa solo se vuelve a elegir plan si el portal está bloqueado
  // por mora. Sin esto, un alumno al día cancelaba su suscripción y creaba otra con un toque.
  if (athlete) {
    const { data: activeSub } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('club_id', clubId)
      .eq('athlete_id', athlete.id)
      .eq('status', 'active')
      .maybeSingle()
    if (activeSub) {
      const access = await getAthleteFinancialAccessState()
      if (!access.delinquency.hardBlocked) {
        throw new Error('Ya tienes una suscripción activa. Para cambiar de plan, contacta al club.')
      }
    }
  }

  if (!athlete) {
    const { data: created, error: createErr } = await supabase
      .from('athletes')
      .insert({
        club_id: clubId,
        name: fullName,
        email,
        status: 'active',
        health_status: 'healthy',
      })
      .select('id')
      .single()

    if (createErr) throw new Error('Error al crear tu perfil de atleta: ' + createErr.message)
    athlete = created
  } else {
    // Reactiva la ficha si venía como `inactive` (registro previo al pago o baja anterior).
    await supabase
      .from('athletes')
      .update({ status: 'active' })
      .eq('id', athlete.id)
      .eq('club_id', clubId)
      .neq('status', 'active')
  }

  // Cancel any existing active subscriptions
  await supabase
    .from('subscriptions')
    .update({ status: 'cancelled' })
    .eq('club_id', clubId)
    .eq('athlete_id', athlete.id)
    .eq('status', 'active')

  // Calculate period dates using proper month-based billing
  const startDate = nowInTimeZone(await getClubTimeZone())
  const startStr = ymdFromDate(startDate)
  const cycle = plan.billing_cycle as BillingCycle

  const periodEnd = calculatePeriodEnd(startDate, cycle)
  const endStr = periodEnd ? ymdFromDate(periodEnd) : null
  const anchorDay = getBillingAnchorDay(startDate)
  const nextStart = calculateNextPeriodStart(startDate, cycle)
  const nextBillingStr = nextStart ? ymdFromDate(nextStart) : null

  // Create subscription (active immediately — athlete gains access while first payment is pending)
  const { error: subErr } = await supabase
    .from('subscriptions')
    .insert({
      club_id: clubId,
      athlete_id: athlete.id,
      plan_id: plan.id,
      status: 'active',
      start_date: startStr,
      end_date: endStr,
      auto_renew: true,
      billing_anchor_day: anchorDay,
      current_period_start: startStr,
      current_period_end: endStr,
      next_billing_date: nextBillingStr,
    })

  if (subErr) throw new Error('Error al crear la suscripción: ' + subErr.message)

  // Cuota de inscripción (pending) — idempotente: no duplicar si ya existe una cuota viva del
  // período (evita chocar con idx_payments_unique_period ante doble inscripción del mismo plan/mes,
  // que antes dejaba la suscripción creada a medias + crash sin error boundary).
  if (plan.price > 0) {
    const { data: existingPay } = await supabase
      .from('payments')
      .select('id')
      .eq('club_id', clubId)
      .eq('athlete_id', athlete.id)
      .eq('plan_id', plan.id)
      .eq('period_start', startStr)
      .in('status', ['pending', 'overdue', 'paid'])
      .maybeSingle()
    if (!existingPay) {
      const { error: payErr } = await supabase
        .from('payments')
        .insert({
          club_id: clubId,
          athlete_id: athlete.id,
          plan_id: plan.id,
          concept: `Inscripción – ${plan.name}`,
          amount: plan.price,
          status: 'pending',
          due_date: startStr,
          period_start: startStr,
          period_end: endStr,
        })
      if (payErr && payErr.code !== '23505') {
        console.error('[enrollInPlan] no se pudo crear la cuota de inscripción:', payErr.message)
      }
    }
  }

  revalidatePath('/dashboard/athlete')
  revalidatePath('/dashboard/subscriptions')
  revalidatePath('/dashboard/payments')

  return { success: true }
}

/**
 * Medios de pago utilizables al INSCRIBIRSE: los que el club habilitó, dejando de las pasarelas
 * solo las que tienen checkout operativo (Flow y MercadoPago con credenciales API). Webpay, Khipu
 * o una pasarela configurada solo con link estático no cobran nada desde la inscripción: antes se
 * ofrecían igual y el alumno veía "¡Todo listo!" sin haber pagado.
 * Sin `payment_settings` (club legacy) solo quedan los medios offline, que confirma el admin.
 */
function resolveEnrollmentPaymentMethodIds(settings: Record<string, unknown>): string[] {
  const enabled = getEnabledPaymentMethodIdsFromClubSettings(settings)
  if (enabled === null) return ['transfer', 'cash']
  const withCheckout = new Set<string>()
  if (resolveFlowConfigFromSettings(settings)) withCheckout.add('flow')
  if (resolveMercadoPagoConfigFromSettings(settings)) withCheckout.add('mercadopago')
  return enabled.filter((id) => isOfflinePaymentMethod(id) || withCheckout.has(id))
}

/**
 * Gather all data needed for the onboarding wizard.
 */
export async function getOnboardingData(): Promise<OnboardingData> {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Club info (including settings for bank_info)
  const { data: club } = await supabase
    .from('clubs')
    .select('id, name, slug, sport_type, logo_url, primary_color, settings')
    .eq('id', clubId)
    .single()

  // Clerk user info
  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || ''
  const photoUrl = user.imageUrl ?? null

  // Check if this is a team sport that requires approval
  const TEAM_SPORTS = ['Fútbol', 'Básquetbol', 'Vóley', 'Rugby', 'Hockey', 'Handball', 'Waterpolo']
  const isTeamSport = TEAM_SPORTS.includes(club?.sport_type ?? '')

  // Current athlete record (if exists)
  let athlete: OnboardingAthlete | null = null
  if (email) {
    const { data } = await supabase
      .from('athletes')
      .select('id, name, phone, birth_date, emergency_contact, emergency_phone, technical_meta, enrollment_status')
      .eq('club_id', clubId)
      .ilike('email', ilikeExact(email))
      .is('archived_at', null)
      .maybeSingle()
    athlete = data as OnboardingAthlete | null
  }
  
  // For team sports: check if athlete needs approval before payment
  const needsApproval = isTeamSport && (!athlete || athlete.enrollment_status === null)
  const isPendingApproval = isTeamSport && athlete?.enrollment_status === 'pending_approval'
  const isApproved = !isTeamSport || athlete?.enrollment_status === 'approved'
  const isRejected = athlete?.enrollment_status === 'rejected'

  // Active or pending_payment subscription
  let hasActiveSubscription = false
  let hasPendingPayment = false
  let pendingPaymentPlanName: string | null = null
  if (athlete) {
    const { data: activeSub } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('club_id', clubId)
      .eq('athlete_id', athlete.id)
      .eq('status', 'active')
      .maybeSingle()
    hasActiveSubscription = !!activeSub

    if (!hasActiveSubscription) {
      const { data: pendingSub } = await supabase
        .from('subscriptions')
        .select('id, payment_method, plans(name)')
        .eq('club_id', clubId)
        .eq('athlete_id', athlete.id)
        .eq('status', 'pending_payment')
        .maybeSingle()
      // Solo los medios OFFLINE (transferencia/efectivo) muestran "pendiente de confirmación del
      // admin". Una pasarela online pendiente = pago no completado → el alumno puede reintentar
      // (vuelve al wizard), no queda encerrado.
      const pendingMethod = (pendingSub as { payment_method?: string } | null)?.payment_method ?? ''
      hasPendingPayment = !!pendingSub && isOfflinePaymentMethod(pendingMethod)
      const planRow = pendingSub?.plans as { name?: string } | null | undefined
      pendingPaymentPlanName = hasPendingPayment ? (planRow?.name ?? null) : null
    }
  }

  // Visible plans
  const { data: plans } = await supabase
    .from('plans')
    .select('id, name, description, price, billing_cycle, session_limit, enrollment_fee')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .eq('is_visible', true)
    .order('price', { ascending: true })

  // Check if profile is complete: has basic info + sport-specific fields
  const hasBasicInfo = !!athlete && !!athlete.phone && !!athlete.birth_date
  const hasSportFields = !!athlete && Object.keys(athlete.technical_meta ?? {}).length > 0
  const profileComplete = hasBasicInfo && hasSportFields
  
  // Check if platform tour has been completed (stored in technical_meta)
  const tourCompleted = !!athlete?.technical_meta?.onboarding_tour_completed

  // Extract bank_info (priorizar payment_settings del formulario de pagos)
  const settings = (club?.settings ?? {}) as Record<string, unknown>
  const psBank = (settings.payment_settings as { bank_info?: Record<string, unknown> } | undefined)?.bank_info
  const topBank = settings.bank_info as Record<string, unknown> | undefined
  const merged = { ...topBank, ...psBank } as {
    bank_name?: string
    account_type?: string
    account_number?: string
    account_holder?: string
    rut?: string
    email?: string
    whatsapp_phone?: string
  }
  const bankInfo =
    merged && (merged.bank_name || merged.account_number || merged.whatsapp_phone) ? merged : null

  return {
    // For team sports: must be approved before payment
    needsEnrollmentRequest: isTeamSport && needsApproval && !hasActiveSubscription,
    isPendingApproval,
    isRejected,
    isApproved,
    isTeamSport,
    // Original onboarding states (only applicable after approval for team sports)
    // Sin suscripción activa pero con pending_payment = ya eligió plan/medio; no repetir wizard
    needsOnboarding: !hasActiveSubscription && !hasPendingPayment && isApproved,
    needsProfileOnboarding: hasActiveSubscription && !profileComplete,
    needsPlatformTour: hasActiveSubscription && profileComplete && !tourCompleted,
    hasPendingPayment,
    pendingPaymentPlanName,
    // Solo campos públicos: este objeto se serializa hacia componentes cliente. `settings` se usa
    // arriba en el servidor (datos bancarios, medios habilitados) y NO se devuelve, porque
    // `payment_settings` guarda las llaves secretas de Flow/MercadoPago.
    club: {
      id: club?.id ?? clubId,
      name: club?.name ?? 'Club',
      slug: club?.slug ?? '',
      sport_type: club?.sport_type ?? null,
      logo_url: club?.logo_url ?? null,
      primary_color: club?.primary_color ?? null,
    },
    enrollmentPaymentMethodIds: resolveEnrollmentPaymentMethodIds(settings),
    bankInfo,
    user: { fullName, email, photoUrl },
    athlete,
    profileComplete,
    tourCompleted,
    hasActiveSubscription,
    plans: (plans ?? []) as OnboardingData['plans'],
  }
}

function calendarDaysOverdue(dueDateYmd: string, todayYmd: string): number {
  const due = new Date(dueDateYmd + 'T12:00:00').getTime()
  const today = new Date(todayYmd + 'T12:00:00').getTime()
  return Math.floor((today - due) / (24 * 60 * 60 * 1000))
}

/**
 * Reglas de acceso del portal atleta: pago inicial pendiente de admin y mora en cuotas.
 */
export async function getAthleteFinancialAccessState(): Promise<AthleteFinancialAccessState> {
  const empty: AthleteFinancialAccessState = {
    awaitingAdminPaymentConfirmation: false,
    delinquency: { isLate: false, daysPastDue: 0, hardBlocked: false, message: null },
  }

  const { userId } = await auth()
  if (!userId) return empty

  let role: string
  try {
    role = await getUserRole()
  } catch {
    return empty
  }
  if (role !== 'athlete') return empty

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) return empty

  const { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (!athlete) return empty

  const { data: pendingSub } = await supabase
    .from('subscriptions')
    .select('id, payment_method')
    .eq('club_id', clubId)
    .eq('athlete_id', athlete.id)
    .eq('status', 'pending_payment')
    .maybeSingle()

  // Solo transferencia/efectivo bloquean el portal esperando confirmación del admin. Una pasarela
  // online pendiente NO debe encerrar al alumno: puede reintentar el pago o cambiar de medio.
  const awaitingAdminPaymentConfirmation =
    !!pendingSub && isOfflinePaymentMethod((pendingSub as { payment_method?: string }).payment_method ?? '')

  const delinquency = {
    isLate: false,
    daysPastDue: 0,
    hardBlocked: false,
    message: null as string | null,
  }

  if (!awaitingAdminPaymentConfirmation) {
    const { data: activeSub } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('club_id', clubId)
      .eq('athlete_id', athlete.id)
      .eq('status', 'active')
      .maybeSingle()

    if (activeSub) {
      const todayStr = todayYmd(await getClubTimeZone())
      const { data: paymentRows } = await supabase
        .from('payments')
        .select('due_date, status')
        .eq('club_id', clubId)
        .eq('athlete_id', athlete.id)
        .in('status', ['pending', 'overdue'])

      const late = (paymentRows ?? []).filter((p) => {
        if (!p.due_date) return p.status === 'overdue'
        if (p.status === 'overdue') return true
        if (p.status === 'pending' && p.due_date < todayStr) return true
        return false
      })

      if (late.length > 0) {
        const daysList = late.map((p) => {
          const due = p.due_date ?? todayStr
          const raw = calendarDaysOverdue(due, todayStr)
          return p.status === 'overdue' ? Math.max(1, raw) : raw
        })
        const daysPastDue = Math.max(...daysList)
        delinquency.isLate = daysPastDue >= 1
        delinquency.daysPastDue = daysPastDue
        delinquency.hardBlocked = daysPastDue >= ATHLETE_OVERDUE_HARD_BLOCK_DAYS
        delinquency.message = delinquency.hardBlocked
          ? 'Para poder seguir inscrito debes regularizar tu suscripción.'
          : `Tienes un pago atrasado (${daysPastDue} ${daysPastDue === 1 ? 'día' : 'días'}). Regularízalo para evitar restricciones en tu acceso.`
      }
    }
  }

  return {
    awaitingAdminPaymentConfirmation,
    delinquency,
  }
}

/**
 * Lo que alguien guarda de su propia ficha, sin lo que se cambia en otra parte: los campeonatos, que se anotan en su
 * pantalla, y en jiu-jitsu el cinturón, que lo da el profesor.
 */
async function ownTechnicalMeta(saved: Record<string, unknown> | null | undefined, incoming: Record<string, unknown> | undefined) {
  const meta = { ...incoming }
  delete meta.tournament_history
  if (saved?.tournament_history) meta.tournament_history = saved.tournament_history
  return isBjj(await getClubSportType()) ? keepRank(saved, meta) : meta
}

/**
 * Save athlete profile with sport-specific technical_meta.
 */
export async function saveAthleteProfile(profile: {
  name: string
  phone?: string
  birth_date?: string
  emergency_contact?: string
  emergency_phone?: string
  technical_meta: Record<string, unknown>
}) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  // Find or create athlete
  let { data: athlete } = await supabase
    .from('athletes')
    .select('id, technical_meta')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  const technical_meta = await ownTechnicalMeta(athlete?.technical_meta as Record<string, unknown> | null, profile.technical_meta)

  if (!athlete) {
    const { data: created, error: createErr } = await supabase
      .from('athletes')
      .insert({
        club_id: clubId,
        name: profile.name,
        email,
        phone: profile.phone || null,
        birth_date: profile.birth_date || null,
        emergency_contact: profile.emergency_contact || null,
        emergency_phone: profile.emergency_phone || null,
        status: 'active',
        health_status: 'healthy',
        technical_meta,
        performance_meta: {},
      })
      .select('id, technical_meta')
      .single()

    if (createErr) throw new Error('Error al crear tu perfil: ' + createErr.message)
    athlete = created
  } else {
    const { error: updateErr } = await supabase
      .from('athletes')
      .update({
        name: profile.name,
        phone: profile.phone || null,
        birth_date: profile.birth_date || null,
        emergency_contact: profile.emergency_contact || null,
        emergency_phone: profile.emergency_phone || null,
        technical_meta,
      })
      .eq('id', athlete.id)
      .eq('club_id', clubId)

    if (updateErr) throw new Error('Error al actualizar tu perfil: ' + updateErr.message)
  }

  revalidatePath('/dashboard/athlete')
  return { success: true, athleteId: athlete.id }
}

/**
 * Request enrollment for team sports (creates athlete record with pending_approval status).
 */
export async function requestEnrollment(profile: {
  name: string
  phone?: string
  birth_date?: string
  emergency_contact?: string
  emergency_phone?: string
  technical_meta?: Record<string, unknown>
  notes?: string
}) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  // Check if athlete already exists
  const { data: existing } = await supabase
    .from('athletes')
    .select('id, enrollment_status, technical_meta')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  const technical_meta = await ownTechnicalMeta(existing?.technical_meta as Record<string, unknown> | null, profile.technical_meta)

  if (existing) {
    // Update existing record
    const { error } = await supabase
      .from('athletes')
      .update({
        name: profile.name,
        phone: profile.phone || null,
        birth_date: profile.birth_date || null,
        emergency_contact: profile.emergency_contact || null,
        emergency_phone: profile.emergency_phone || null,
        technical_meta,
        enrollment_status: 'pending_approval',
        enrollment_requested_at: new Date().toISOString(),
        notes: profile.notes || null,
      })
      .eq('id', existing.id)
      .eq('club_id', clubId)

    if (error) throw new Error('Error al enviar solicitud: ' + error.message)
  } else {
    // Create new athlete with pending status
    const { error } = await supabase
      .from('athletes')
      .insert({
        club_id: clubId,
        user_id: userId,
        name: profile.name,
        email,
        phone: profile.phone || null,
        birth_date: profile.birth_date || null,
        emergency_contact: profile.emergency_contact || null,
        emergency_phone: profile.emergency_phone || null,
        technical_meta,
        performance_meta: {},
        status: 'inactive', // Will become active after approval + payment
        health_status: 'healthy',
        enrollment_status: 'pending_approval',
        enrollment_requested_at: new Date().toISOString(),
        notes: profile.notes || null,
      })

    if (error) throw new Error('Error al crear solicitud: ' + error.message)
  }

  revalidatePath('/dashboard/athlete')
  revalidatePath('/dashboard/athletes')
  return { success: true }
}

/**
 * Approve or reject an athlete's enrollment request (admin/coach only).
 */
export async function reviewEnrollment(
  athleteId: string, 
  decision: 'approved' | 'rejected',
  notes?: string
) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Get reviewer's user_club record
  const { data: reviewer } = await supabase
    .from('user_clubs')
    .select('id, role')
    .eq('user_id', userId)
    .eq('club_id', clubId)
    .maybeSingle()

  if (!reviewer || !['admin', 'admin_athlete', 'coach'].includes(reviewer.role)) {
    throw new Error('No tienes permisos para aprobar solicitudes')
  }

  // Get athlete info for email notification
  const { data: athlete } = await supabase
    .from('athletes')
    .select('id, name, email, enrollment_status')
    .eq('id', athleteId)
    .eq('club_id', clubId)
    .single()

  if (!athlete) throw new Error('Atleta no encontrado')
  if (athlete.enrollment_status !== 'pending_approval') {
    throw new Error('Esta solicitud ya fue procesada')
  }

  // Update athlete status
  const { error } = await supabase
    .from('athletes')
    .update({
      enrollment_status: decision,
      enrollment_reviewed_at: new Date().toISOString(),
      enrollment_reviewed_by: reviewer.id,
      enrollment_notes: notes || null,
      status: decision === 'approved' ? 'active' : 'inactive',
    })
    .eq('id', athleteId)
    .eq('club_id', clubId)

  if (error) throw new Error('Error al procesar solicitud: ' + error.message)

  // Get club info for email
  const { data: club } = await supabase
    .from('clubs')
    .select('name, slug')
    .eq('id', clubId)
    .single()

  // Send email notification
  if (athlete.email && club) {
    try {
      await sendEnrollmentDecisionEmail({
        to: athlete.email,
        athleteName: athlete.name,
        clubName: club.name,
        clubSlug: club.slug,
        decision,
        notes,
      })
    } catch (emailErr) {
      console.error('Error sending enrollment decision email:', emailErr)
      // Don't fail the whole operation if email fails
    }
  }

  revalidatePath('/dashboard/athlete')
  revalidatePath('/dashboard/athletes')
  return { success: true }
}

/**
 * Get pending enrollment requests for admin/coach.
 */
export async function getPendingEnrollments() {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('athletes')
    .select('id, name, email, phone, birth_date, technical_meta, enrollment_requested_at, notes')
    .eq('club_id', clubId)
    .eq('enrollment_status', 'pending_approval')
    .order('enrollment_requested_at', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

/**
 * Send email notification for enrollment decision.
 */
async function sendEnrollmentDecisionEmail(params: {
  to: string
  athleteName: string
  clubName: string
  clubSlug: string
  decision: 'approved' | 'rejected'
  notes?: string
}) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://apexleap.cl'
  const joinUrl = `${baseUrl}/${params.clubSlug}/signin`

  const subject = params.decision === 'approved'
    ? `¡Bienvenido a ${params.clubName}! Tu solicitud fue aprobada`
    : `Actualización sobre tu solicitud en ${params.clubName}`

  const html = params.decision === 'approved'
    ? `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #16a34a;">¡Felicitaciones, ${params.athleteName}!</h1>
        <p>Tu solicitud de inscripción en <strong>${params.clubName}</strong> ha sido <strong style="color: #16a34a;">aprobada</strong>.</p>
        ${params.notes ? `<p><em>Mensaje de ${params.clubName}: ${params.notes}</em></p>` : ''}
        <p>Ya puedes completar tu inscripción seleccionando un plan y realizando el pago.</p>
        <div style="margin: 24px 0;">
          <a href="${joinUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; display: inline-block;">
            Completar Inscripción
          </a>
        </div>
        <p style="color: #6b7280; font-size: 14px;">Si tienes alguna pregunta, escribe directamente a ${params.clubName}.</p>
      </div>
    `
    : `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #18181b;">Hola, ${params.athleteName}</h1>
        <p>Lamentamos informarte que tu solicitud de inscripción en <strong>${params.clubName}</strong> no fue aprobada en esta oportunidad.</p>
        ${params.notes ? `<p><em>Mensaje de ${params.clubName}: ${params.notes}</em></p>` : ''}
        <p>Si tienes alguna pregunta, escribe directamente a ${params.clubName}.</p>
        <p style="color: #6b7280; font-size: 14px;">Gracias por tu interés en ${params.clubName}.</p>
      </div>
    `

  // Use Resend or other email service
  const resendApiKey = process.env.RESEND_API_KEY
  if (!resendApiKey) {
    console.log('RESEND_API_KEY not configured, skipping email')
    return
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL || 'ApexLeap <noreply@apexleap.cl>',
      to: params.to,
      subject,
      html,
    }),
  })

  if (!response.ok) {
    const error = await response.text()
    throw new Error(`Email send failed: ${error}`)
  }
}

/**
 * Enroll athlete in plan with chosen payment method.
 */
export async function enrollWithPayment(
  planId: string,
  paymentMethod: string,
  receiptUrl?: string,
  transferReceiptSource?: 'upload' | 'whatsapp'
) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || email || 'Atleta'
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  // Validate plan
  const { data: plan, error: planErr } = await supabase
    .from('plans')
    .select('id, name, billing_cycle, price, enrollment_fee')
    .eq('id', planId)
    .eq('club_id', clubId)
    .eq('is_active', true)
    .eq('is_visible', true)
    .single()

  if (planErr || !plan) throw new Error('Plan no encontrado o no disponible')

  const { data: clubRow } = await supabase
    .from('clubs')
    .select('settings')
    .eq('id', clubId)
    .single()
  const clubSettings = (clubRow?.settings ?? {}) as Record<string, unknown>
  const enabledIds = getEnabledPaymentMethodIdsFromClubSettings(clubSettings)
  assertPaymentMethodEnabled(enabledIds, paymentMethod)

  // Una pasarela solo sirve para inscribirse si puede abrir un checkout real (credenciales API).
  // Antes Flow/Webpay/Khipu dejaban una cuota "pendiente" que nadie podía confirmar (las
  // pasarelas no se marcan a mano) y el alumno veía "¡Todo listo!" sin haber pagado. Se valida
  // ANTES de crear la ficha o tocar suscripciones, para no dejar nada a medias.
  const isGatewayMethod = (ONLINE_GATEWAY_IDS as readonly string[]).includes(paymentMethod)
  const mpConfig = paymentMethod === 'mercadopago' ? resolveMercadoPagoConfigFromSettings(clubSettings) : null
  const flowConfig = paymentMethod === 'flow' ? resolveFlowConfigFromSettings(clubSettings) : null
  if (isGatewayMethod && !mpConfig && !flowConfig) {
    throw new Error('Este medio de pago no está disponible para inscribirse en línea. Elige otro medio o contacta al club.')
  }

  // Find or create athlete record (auto-link on enrollment)
  let { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (!athlete) {
    const { data: created, error: createErr } = await supabase
      .from('athletes')
      .insert({
        club_id: clubId,
        name: fullName,
        email,
        status: 'active',
        health_status: 'healthy',
        technical_meta: {},
        performance_meta: {},
      })
      .select('id')
      .single()

    if (createErr) throw new Error('Error al crear tu perfil: ' + createErr.message)
    athlete = created
  } else {
    // Si la ficha se creó como `inactive` en el paso de datos previo al pago (o quedó inactiva
    // tras una baja anterior), al inscribirse vuelve a `active`. neq evita un update inútil.
    await supabase
      .from('athletes')
      .update({ status: 'active' })
      .eq('id', athlete.id)
      .eq('club_id', clubId)
      .neq('status', 'active')
  }

  // Cancel existing active or pending_payment subscriptions
  await cancelPriorSubscriptions(supabase, clubId, athlete.id)

  const startDate = nowInTimeZone(await getClubTimeZone())
  const startStr = ymdFromDate(startDate)
  const cycle = plan.billing_cycle as BillingCycle
  const periodEnd = calculatePeriodEnd(startDate, cycle)
  const endStr = periodEnd ? ymdFromDate(periodEnd) : null
  const anchorDay = getBillingAnchorDay(startDate)
  const nextStart = calculateNextPeriodStart(startDate, cycle)
  const nextBillingStr = nextStart ? ymdFromDate(nextStart) : null

  // Hasta integrar cobro online end-to-end, todos los medios requieren confirmación del admin
  const isTransfer = paymentMethod === 'transfer'
  if (isTransfer) {
    const viaWhatsapp = transferReceiptSource === 'whatsapp'
    if (!receiptUrl && !viaWhatsapp) {
      throw new Error('Adjunta el comprobante o indica que lo enviarás por WhatsApp.')
    }
  }
  const pending = subscriptionRequiresPaymentConfirmation(paymentMethod)
  const subStatus = pending ? ('pending_payment' as const) : ('active' as const)

  // Create subscription
  const { data: newSub, error: subErr } = await supabase
    .from('subscriptions')
    .insert({
      club_id: clubId,
      athlete_id: athlete.id,
      plan_id: plan.id,
      status: subStatus,
      start_date: startStr,
      end_date: endStr,
      payment_method: paymentMethod,
      auto_renew: subStatus === 'active',
      billing_anchor_day: anchorDay,
      current_period_start: startStr,
      current_period_end: endStr,
      next_billing_date: nextBillingStr,
    })
    .select('id')
    .single()

  if (subErr || !newSub) throw new Error('Error al crear la suscripción: ' + (subErr?.message ?? ''))

  // Create payment record
  const totalAmount = (plan.price ?? 0) + (plan.enrollment_fee ?? 0)
  const concept = plan.enrollment_fee && plan.enrollment_fee > 0
    ? `Inscripción + Matrícula – ${plan.name}`
    : `Inscripción – ${plan.name}`

  // ── Pasarela online con checkout dinámico (MercadoPago): crea la preferencia y devuelve el
  // init_point para redirigir al alumno a MercadoPago. La suscripción queda pending_payment hasta
  // que el webhook/reconcile confirme el pago (ahí se activa). Reutiliza los mismos helpers que el
  // pago desde el portal para que el reintento sea seguro (no choca con el índice único de período).
  if (mpConfig && totalAmount > 0) {
    // Cierra intentos de pasarela previos abandonados antes de crear el nuevo (evita duplicados).
    await supersedePendingGatewayPayments(supabase, clubId, athlete.id)

    const { id: paymentId, created } = await ensureSelfPayPayment(supabase, {
      clubId,
      athleteId: athlete.id,
      planId: plan.id,
      subscriptionId: newSub.id,
      concept,
      amount: totalAmount,
      dueDate: startStr,
      method: 'mercadopago',
      periodStartStr: startStr,
      periodEndStr: endStr,
      reuse: 'overwrite',
    })

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
    const externalReference = `pay_${paymentId}`
    try {
      const pref = await createMercadoPagoPreference(mpConfig, {
        externalReference,
        title: concept,
        amount: totalAmount,
        payerEmail: email,
        backUrl: `${baseUrl}/api/payments/mercadopago/return`,
        notificationUrl: `${baseUrl}/api/webhooks/mercadopago?ext=${encodeURIComponent(externalReference)}`,
      })
      await supabase
        .from('payments')
        .update({ transaction_id: pref.id, notes: `MercadoPago order: ${externalReference}` })
        .eq('id', paymentId)
        .eq('club_id', clubId)

      // No revalidar: el cliente navega de inmediato a MercadoPago. Un revalidatePath
      // dispara un refetch del RSC que la navegación aborta ("Load failed" en Safari) →
      // crashea antes de redirigir. La página es force-dynamic y se recarga al volver.
      return { success: true, isTransfer: false, pendingConfirmation: true, initPoint: pref.initPoint }
    } catch (e) {
      if (created) {
        await supabase.from('payments').delete().eq('id', paymentId).eq('club_id', clubId)
      }
      throw e
    }
  }

  // ── Flow: mismo patrón que MercadoPago. Crea la orden y devuelve el checkout; la suscripción
  // queda pending_payment hasta que el webhook/return confirme el pago contra la API de Flow.
  if (flowConfig && totalAmount > 0) {
    await supersedePendingGatewayPayments(supabase, clubId, athlete.id)

    const { id: paymentId, created } = await ensureSelfPayPayment(supabase, {
      clubId,
      athleteId: athlete.id,
      planId: plan.id,
      subscriptionId: newSub.id,
      concept,
      amount: totalAmount,
      dueDate: startStr,
      method: 'flow',
      periodStartStr: startStr,
      periodEndStr: endStr,
      reuse: 'overwrite',
    })

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
    const commerceOrder = `pay_${paymentId}`
    try {
      const flowOrder = await createFlowPayment(flowConfig, {
        commerceOrder,
        subject: concept.slice(0, 90),
        currency: 'CLP',
        amount: totalAmount,
        email,
        urlConfirmation: `${baseUrl}/api/webhooks/flow`,
        urlReturn: `${baseUrl}/api/payments/flow/return`,
      })
      await supabase
        .from('payments')
        .update({ transaction_id: flowOrder.token, notes: `Flow order: ${commerceOrder}` })
        .eq('id', paymentId)
        .eq('club_id', clubId)

      // No revalidar: el cliente navega de inmediato a Flow (mismo motivo que en MercadoPago).
      return { success: true, isTransfer: false, pendingConfirmation: true, checkoutUrl: flowOrder.checkoutUrl }
    } catch (e) {
      if (created) {
        await supabase.from('payments').delete().eq('id', paymentId).eq('club_id', clubId)
      }
      throw e
    }
  }

  // ── Resto de medios (transferencia y efectivo): se registra el pago pendiente para
  // confirmación del admin.
  if (totalAmount > 0) {
    const notes = isTransfer
      ? receiptUrl
        ? `Comprobante: ${receiptUrl}`
        : transferReceiptSource === 'whatsapp'
          ? 'Comprobante enviado por WhatsApp (pendiente de revisión).'
          : null
      : null

    await supabase
      .from('payments')
      .insert({
        club_id: clubId,
        athlete_id: athlete.id,
        plan_id: plan.id,
        subscription_id: newSub.id,
        concept,
        amount: totalAmount,
        status: 'pending',
        due_date: startStr,
        payment_method: paymentMethod,
        notes,
        period_start: startStr,
        period_end: endStr,
      })

    // Aviso al admin: inscripción con pago pendiente de validación.
    await notifyAdminsPaymentSubmitted(supabase, {
      clubId,
      athleteId: athlete.id,
      amount: totalAmount,
      paymentMethod,
      concept,
      planName: plan.name,
      state: 'pending',
      hasReceipt: !!receiptUrl,
    })
  }

  revalidatePath('/dashboard/athlete')
  revalidatePath('/dashboard/subscriptions')
  revalidatePath('/dashboard/payments')

  // `pendingConfirmation`: la suscripción quedó esperando que el admin confirme el pago; el
  // cliente no debe mostrar "cuenta activada".
  return { success: true, isTransfer, pendingConfirmation: pending }
}

/**
 * Upload a transfer receipt image to Supabase Storage.
 */
export async function uploadTransferReceipt(formData: FormData) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const file = formData.get('file') as File | null
  if (!file) throw new Error('No se adjuntó ningún archivo')
  if (!file.type.startsWith('image/')) throw new Error('El comprobante debe ser una imagen')
  if (file.size > TRANSFER_RECEIPT_MAX_BYTES) {
    throw new Error(
      `La imagen supera el máximo permitido (${Math.round(TRANSFER_RECEIPT_MAX_BYTES / (1024 * 1024))} MB). Reduce el tamaño o comprueba la foto.`
    )
  }

  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${clubId}/receipts/${userId}-${Date.now()}.${ext}`

  // Bucket PRIVADO: los comprobantes bancarios son datos sensibles y no deben ser accesibles por
  // URL pública adivinable. El admin genera una URL firmada on-demand para verlos.
  // Nota: si el bucket ya existía como público, hay que cambiarlo a privado en Supabase
  // (Storage → payment-receipts → Make private); createBucket no altera uno existente.
  await supabase.storage.createBucket('payment-receipts', {
    public: false,
    fileSizeLimit: TRANSFER_RECEIPT_MAX_BYTES,
  })

  const { error } = await supabase.storage
    .from('payment-receipts')
    .upload(path, file, { upsert: true })

  if (error) throw new Error('Error al subir comprobante: ' + error.message)

  // Se devuelve/guarda la RUTA dentro del bucket (no una URL pública).
  return { path }
}

/**
 * Athlete updates their own profile data (personal info + sport-specific technical_meta).
 */
export async function saveAthleteProfileSelf(profile: {
  name: string
  phone?: string
  birth_date?: string
  emergency_contact?: string
  emergency_phone?: string
  technical_meta: Record<string, unknown>
}) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró email asociado a tu cuenta')

  const { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (!athlete) throw new Error('No se encontró tu perfil de atleta')

  const sheet = await changeAthleteMeta(athlete.id, async ({ technical_meta }) =>
    ({ meta: await ownTechnicalMeta(technical_meta, profile.technical_meta) }))
  if (sheet.error) throw new Error(sheet.error)

  const { error } = await supabase
    .from('athletes')
    .update({
      name: profile.name,
      phone: profile.phone ?? null,
      birth_date: profile.birth_date ?? null,
      emergency_contact: profile.emergency_contact ?? null,
      emergency_phone: profile.emergency_phone ?? null,
    })
    .eq('id', athlete.id)
    .eq('club_id', clubId)

  if (error) throw new Error('Error al guardar el perfil: ' + error.message)

  revalidatePath('/dashboard/athlete')
  revalidatePath('/dashboard/athlete/profile')
}

/**
 * Guarda los datos de contacto del atleta al INICIO del registro (primer paso del wizard,
 * antes de elegir plan y pagar). Así el club siempre tiene teléfono y contacto de emergencia,
 * aunque el alumno no complete el pago (típico en transferencia/efectivo, donde antes el paso
 * de perfil solo aparecía tras confirmar el pago y volver a entrar).
 *
 * La ficha se crea como `inactive` para NO inflar los KPIs de atletas activos (dashboard y
 * stats cuentan solo `status === 'active'`). Al inscribirse (enrollWithPayment / enrollInPlan)
 * la ficha pasa a `active`.
 */
export async function saveRegistrationContact(contact: {
  name: string
  phone: string
  emergency_contact: string
  emergency_phone: string
}) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const name = contact.name?.trim()
  const phone = contact.phone?.trim()
  const emergencyContact = contact.emergency_contact?.trim()
  const emergencyPhone = contact.emergency_phone?.trim()

  if (!name) throw new Error('El nombre es obligatorio')
  if (!phone) throw new Error('El teléfono es obligatorio')
  if (!emergencyContact) throw new Error('El nombre del contacto de emergencia es obligatorio')
  if (!emergencyPhone) throw new Error('El teléfono de emergencia es obligatorio')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  // Solo la ficha vigente: un alumno dado de baja conserva su email en la ficha archivada, y
  // sin el filtro `.maybeSingle()` falla con 2 filas (archivada + vigente) → data null → el
  // insert de abajo chocaba con idx_athletes_unique_email al volver a registrarse.
  const { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (athlete) {
    // Ya existe (p. ej. reinscripción): solo actualizamos contacto, sin tocar estado ni
    // technical_meta/birth_date que se completan en el paso de perfil.
    const { error } = await supabase
      .from('athletes')
      .update({
        name,
        phone,
        emergency_contact: emergencyContact,
        emergency_phone: emergencyPhone,
      })
      .eq('id', athlete.id)
      .eq('club_id', clubId)

    if (error) throw new Error('Error al guardar tus datos: ' + error.message)
    revalidatePath('/dashboard/athlete')
    return { success: true, athleteId: athlete.id }
  }

  const { data: created, error: createErr } = await supabase
    .from('athletes')
    .insert({
      club_id: clubId,
      name,
      email,
      phone,
      emergency_contact: emergencyContact,
      emergency_phone: emergencyPhone,
      status: 'inactive',
      health_status: 'healthy',
      technical_meta: {},
      performance_meta: {},
    })
    .select('id')
    .single()

  if (createErr) throw new Error('Error al guardar tus datos: ' + createErr.message)
  revalidatePath('/dashboard/athlete')
  return { success: true, athleteId: created.id }
}

/**
 * Mark the platform tour as completed for the current athlete.
 */
export async function markTourCompleted() {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró email')

  const { data: athlete } = await supabase
    .from('athletes')
    .select('id, technical_meta')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (!athlete) throw new Error('No se encontró tu perfil de atleta')

  const currentMeta = (athlete.technical_meta ?? {}) as Record<string, unknown>
  
  const { error } = await supabase
    .from('athletes')
    .update({
      technical_meta: {
        ...currentMeta,
        onboarding_tour_completed: true,
        onboarding_tour_completed_at: new Date().toISOString(),
      },
    })
    .eq('id', athlete.id)
    .eq('club_id', clubId)

  if (error) throw new Error('Error al guardar: ' + error.message)

  revalidatePath('/dashboard/athlete')
}

// ─── Team-sport athlete-facing data ──────────────────────────────────────────

async function getMyAthleteId(): Promise<{ athleteId: string; clubId: string }> {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')
  const clubId = await getClubId()
  const supabase = createAdminClient()
  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null

  if (!email) throw new Error('No se encontró email')
  const { data } = await supabase
    .from('athletes').select('id, email, name').eq('club_id', clubId).ilike('email', ilikeExact(email)).is('archived_at', null).maybeSingle()

  if (!data) throw new Error('Perfil de atleta no encontrado')
  return { athleteId: data.id, clubId }
}

/**
 * Get rosters (call-ups) where this athlete is included.
 */
export async function getMyRosters() {
  const { athleteId, clubId } = await getMyAthleteId()
  const supabase = createAdminClient()

  // rosters!inner + filtro por club_id: `roster_athletes` no tiene club_id, así que el
  // aislamiento multi-tenant se garantiza exigiendo que el roster pertenezca al club activo.
  const { data, error } = await supabase
    .from('roster_athletes')
    .select(`
      id, number, position, is_captain, is_starter, status,
      rosters!inner (
        id, name, match_date, opponent, venue, notes,
        competitions ( id, name, type )
      )
    `)
    .eq('athlete_id', athleteId)
    .eq('rosters.club_id', clubId)

  if (error) throw new Error(error.message)

  type RosterRow = {
    id: string; number: number | null; position: string | null
    is_captain: boolean; is_starter?: boolean | null; status: string
    rosters: {
      id: string; name: string; match_date: string
      opponent: string | null; venue: string | null; notes: string | null
      competitions: { id: string; name: string; type: string } | null
    } | null
  }

  return ((data ?? []) as unknown as RosterRow[])
    .filter((r) => r.rosters !== null)
    .sort((a, b) => (b.rosters!.match_date).localeCompare(a.rosters!.match_date))
}

/**
 * Get matches where the athlete was in the roster.
 */
export async function getMyMatches() {
  const { athleteId, clubId } = await getMyAthleteId()
  const supabase = createAdminClient()

  // Get roster IDs this athlete belongs to (scoped al club vía rosters!inner)
  const { data: rosterRows } = await supabase
    .from('roster_athletes')
    .select('roster_id, rosters!inner(club_id)')
    .eq('athlete_id', athleteId)
    .eq('rosters.club_id', clubId)

  const rosterIds = (rosterRows ?? []).map((r) => r.roster_id).filter(Boolean)
  if (rosterIds.length === 0) return []

  // Get matches linked to those rosters
  const { data: matches, error } = await supabase
    .from('matches')
    .select('*, competitions(id, name)')
    .eq('club_id', clubId)
    .in('roster_id', rosterIds)
    .order('match_date', { ascending: false })

  if (error) throw new Error(error.message)
  return matches ?? []
}

/**
 * Get aggregated personal stats for this athlete across all matches.
 */
export async function getMyStats() {
  const { athleteId, clubId } = await getMyAthleteId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('match_events')
    .select('event_type, event_value, match_id, matches(match_date, opponent, competitions(name))')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  type EventRow = {
    event_type: string; event_value: number; match_id: string
    matches: { match_date: string; opponent: string | null; competitions: { name: string } | null } | null
  }

  const events = (data ?? []) as unknown as EventRow[]

  // Aggregate totals
  const totals: Record<string, number> = {}
  for (const ev of events) {
    totals[ev.event_type] = (totals[ev.event_type] ?? 0) + Number(ev.event_value)
  }

  // Per-match breakdown
  const byMatch = new Map<string, { match_date: string; opponent: string; competition: string; stats: Record<string, number> }>()
  for (const ev of events) {
    if (!byMatch.has(ev.match_id)) {
      byMatch.set(ev.match_id, {
        match_date: ev.matches?.match_date ?? '',
        opponent: ev.matches?.opponent ?? '—',
        competition: ev.matches?.competitions?.name ?? '',
        stats: {},
      })
    }
    const entry = byMatch.get(ev.match_id)!
    entry.stats[ev.event_type] = (entry.stats[ev.event_type] ?? 0) + Number(ev.event_value)
  }

  return {
    totals,
    matchCount: byMatch.size,
    byMatch: Array.from(byMatch.values()).sort((a, b) => b.match_date.localeCompare(a.match_date)),
  }
}

/**
 * Get a specific roster where this athlete is included.
 */
export async function getMyRosterById(rosterId: string) {
  const { athleteId, clubId } = await getMyAthleteId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('roster_athletes')
    .select(`
      id, number, position, is_captain, is_starter, status,
      rosters!inner (
        id, name, match_date, opponent, venue, notes,
        competitions ( id, name, type, status ),
        matches ( id, home_score, away_score, status, is_home )
      )
    `)
    .eq('roster_id', rosterId)
    .eq('athlete_id', athleteId)
    .eq('rosters.club_id', clubId)
    .single()

  if (error) throw new Error(error.message)
  if (!data) throw new Error('Citación no encontrada')

  return data
}

/**
 * Athlete self-submits a payment for an existing subscription (renewal/overdue).
 * Creates a pending payment record tied to their subscription.
 * For transfer: stores the receipt URL in notes. Admin confirms manually.
 * For other methods (cash, card, etc.): creates a pending record for admin to confirm.
 */
export async function submitSelfPayment(params: {
  paymentMethod: string
  receiptUrl?: string
  concept?: string
  /** Si transferencia sin archivo: el atleta enviará el comprobante por WhatsApp */
  transferReceiptSource?: 'upload' | 'whatsapp'
  /** Cuota que el alumno vio en pantalla. */
  expectedPaymentId?: string | null
}) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  // Get athlete
  const { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()

  if (!athlete) throw new Error('No se encontró tu perfil de atleta')

  const { data: clubRow } = await supabase
    .from('clubs')
    .select('settings')
    .eq('id', clubId)
    .single()
  const enabledIds = getEnabledPaymentMethodIdsFromClubSettings(
    (clubRow?.settings ?? {}) as Record<string, unknown>
  )
  assertPaymentMethodEnabled(enabledIds, params.paymentMethod)
  // Webpay y Khipu no tienen integración ni link de pago: aceptarlos dejaba una "solicitud" que
  // nunca se cobraba ni se podía confirmar (el admin no puede marcar pasarelas a mano).
  if (params.paymentMethod === 'webpay' || params.paymentMethod === 'khipu') {
    throw new Error('Este medio de pago no está disponible. Paga por transferencia, efectivo u otro medio en línea.')
  }

  // Get active subscription + plan (including billing anchor day for period calc)
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('id, plan_id, billing_anchor_day, current_period_start, plans(id, name, price, billing_cycle)')
    .eq('club_id', clubId)
    .eq('athlete_id', athlete.id)
    .eq('status', 'active')
    .maybeSingle()

  if (!subscription) throw new Error('No se encontró una suscripción activa. Contacta al club.')

  const plansData = subscription.plans as unknown
  const plan = Array.isArray(plansData)
    ? plansData[0]
    : (plansData as { id: string; name: string; price: number; billing_cycle: string } | null)

  if (!plan) throw new Error('No se encontró el plan asociado a tu suscripción')

  const today = nowInTimeZone(await getClubTimeZone())
  const todayStr = ymdFromDate(today)
  const cycle = plan.billing_cycle as BillingCycle

  const refStart = subscription.current_period_start
    ? parseYmd(subscription.current_period_start as string)
    : null
  const anchorDay = subscription.billing_anchor_day ?? getBillingAnchorDay(today)
  const target = await resolveSelfPayPeriod(supabase, {
    clubId,
    athleteId: athlete.id,
    planId: plan.id,
    cycle,
    anchorDay,
    refStart,
    now: today,
    method: params.paymentMethod,
    expectedPaymentId: params.expectedPaymentId,
  })
  if ('error' in target) return { error: target.error }
  const { periodStart, periodStartStr, periodEndStr } = target

  const month = periodStart.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  const concept = params.concept || `${plan.name} – ${month}`

  if (params.paymentMethod === 'transfer') {
    if (!params.receiptUrl && params.transferReceiptSource !== 'whatsapp') {
      throw new Error('Adjunta el comprobante o envíalo por WhatsApp y luego confirma aquí.')
    }
  }

  let notes: string | null = null
  if (params.paymentMethod === 'transfer') {
    if (params.receiptUrl) notes = `Comprobante: ${params.receiptUrl}`
    else if (params.transferReceiptSource === 'whatsapp') {
      notes = 'Comprobante enviado por WhatsApp (pendiente de revisión).'
    }
  }

  // Reutiliza la cuota del período si ya existe (p. ej. la que emitió el cron): insertar otra
  // chocaba con idx_payments_unique_period. La cuota conserva su vencimiento y su monto.
  const { amount: submittedAmount } = await ensureSelfPayPayment(supabase, {
    clubId,
    athleteId: athlete.id,
    planId: plan.id,
    subscriptionId: subscription.id,
    concept,
    amount: Number(plan.price),
    dueDate: todayStr,
    method: params.paymentMethod,
    periodStartStr,
    periodEndStr,
    notes,
    reuse: 'keep_debt',
  })

  // Aviso al admin: el pago queda pendiente de validación y nadie lo mira si no llega un correo.
  await notifyAdminsPaymentSubmitted(supabase, {
    clubId,
    athleteId: athlete.id,
    amount: submittedAmount,
    paymentMethod: params.paymentMethod,
    concept,
    planName: plan.name,
    state: 'pending',
    hasReceipt: !!params.receiptUrl,
  })

  revalidatePath('/dashboard/athlete/payments')
  revalidatePath('/dashboard/payments')

  return { success: true, isTransfer: params.paymentMethod === 'transfer' }
}

/**
 * Marca como `failed` los pagos de pasarela (Flow/MercadoPago/…) que quedaron `pending`
 * de intentos anteriores del mismo atleta. Evita que un checkout abandonado sin volver
 * (pestaña cerrada, sin webhook) quede colgado como "pendiente de validación" para siempre.
 * No toca pagos por transferencia/efectivo, que sí esperan confirmación del admin.
 */
async function supersedePendingGatewayPayments(
  supabase: ReturnType<typeof createAdminClient>,
  clubId: string,
  athleteId: string,
) {
  await supabase
    .from('payments')
    .update({ status: 'failed', notes: 'Reemplazado por un nuevo intento de pago' })
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .in('status', ['pending', 'overdue'])
    .in('payment_method', [...ONLINE_GATEWAY_IDS])
}

/**
 * Devuelve la fila de `payments` sobre la que se cobra: reutiliza la cuota pendiente/vencida del
 * mismo período si ya existe (insertar otra chocaría con `idx_payments_unique_period`) o crea una.
 *
 * `reuse` decide qué pasa cuando la cuota ya existe:
 *
 * - `'keep_debt'` (pago de una cuota desde el portal): la cuota es la DEUDA vigente y no se
 *   reescribe. Conserva su estado, su vencimiento, su monto y su concepto.
 *     · Antes se dejaba `pending` con `due_date = hoy`: avisar una transferencia (incluso "por
 *       WhatsApp", sin adjunto) reiniciaba la mora y el bloqueo del portal.
 *     · Antes se le ponía el medio de la pasarela: si el alumno abandonaba el checkout, el cron y
 *       los handlers de retorno pasaban la cuota a `failed` y la deuda del período desaparecía
 *       (nadie la reemite: `next_billing_date` ya avanzó). Ahora una pasarela NO marca la cuota;
 *       el intento queda ligado solo por `transaction_id`, y el medio se fija recién al pagarse.
 *     · El monto a cobrar es el de la cuota (respeta descuentos que el admin haya puesto).
 *   Transferencia/efectivo sí marcan el medio y anexan el comprobante: es lo que el admin valida.
 *
 * - `'overwrite'` (inscripción): la fila previa es un intento anterior de la misma inscripción;
 *   los términos son los del nuevo intento, así que se reescribe completa.
 *
 * Devuelve el id, si la fila fue creada aquí (para revertirla si la pasarela falla sin borrar una
 * cuota preexistente) y el monto que corresponde cobrar.
 */
async function ensureSelfPayPayment(
  supabase: ReturnType<typeof createAdminClient>,
  params: {
    clubId: string
    athleteId: string
    planId: string
    subscriptionId: string
    concept: string
    amount: number
    dueDate: string
    method: string
    periodStartStr: string | null
    periodEndStr: string | null
    /** Solo se escribe si viene definido (p. ej. comprobante de transferencia). */
    notes?: string | null
    reuse: 'keep_debt' | 'overwrite'
  },
): Promise<{ id: string; created: boolean; amount: number }> {
  const { clubId, athleteId, planId, subscriptionId, concept, amount, dueDate, method, periodStartStr, periodEndStr, notes, reuse } = params
  const isGateway = (ONLINE_GATEWAY_IDS as readonly string[]).includes(method)

  if (periodStartStr) {
    const { data: existing } = await supabase
      .from('payments')
      .select('id, amount, notes')
      .eq('club_id', clubId)
      .eq('athlete_id', athleteId)
      .eq('plan_id', planId)
      .eq('period_start', periodStartStr)
      .in('status', ['pending', 'overdue'])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (existing) {
      let patch: Record<string, unknown>
      let chargeAmount: number

      if (reuse === 'overwrite') {
        patch = {
          subscription_id: subscriptionId,
          concept,
          amount,
          status: 'pending',
          due_date: dueDate,
          payment_method: method,
          period_end: periodEndStr,
          ...(notes !== undefined ? { notes } : {}),
        }
        chargeAmount = amount
      } else {
        patch = { subscription_id: subscriptionId }
        if (!isGateway) {
          patch.payment_method = method
          if (notes) {
            // El aviso más reciente va primero: el admin lee el primer "Comprobante: <ruta>".
            const prev = ((existing.notes as string | null) ?? '').trim()
            patch.notes = !prev ? notes : prev.includes(notes) ? prev : `${notes}\n${prev}`
          }
        }
        const owed = Number(existing.amount)
        chargeAmount = Number.isFinite(owed) ? Math.round(owed) : amount
        // Una cuota en $0 (p. ej. beca que dejó el admin) no se cobra por pasarela: antes se le
        // reescribía el monto con el precio del plan y se cobraba completo.
        if (isGateway && !(chargeAmount > 0)) {
          throw new Error('Esta cuota no tiene un monto por pagar. Contacta al club.')
        }
      }

      const { error: updErr } = await supabase
        .from('payments')
        .update(patch)
        .eq('id', existing.id)
        .eq('club_id', clubId)
      if (updErr) throw new Error('No se pudo preparar el pago pendiente')
      return { id: existing.id, created: false, amount: chargeAmount }
    }
  }

  const { data: payment, error: paymentErr } = await supabase
    .from('payments')
    .insert({
      club_id: clubId,
      athlete_id: athleteId,
      plan_id: planId,
      subscription_id: subscriptionId,
      concept,
      amount,
      status: 'pending',
      due_date: dueDate,
      payment_method: method,
      notes: notes ?? null,
      period_start: periodStartStr,
      period_end: periodEndStr,
    })
    .select('id')
    .single()
  if (paymentErr || !payment) {
    console.error('[ensureSelfPayPayment] insert falló:', paymentErr?.message)
    throw new Error('No se pudo registrar el pago pendiente')
  }
  return { id: payment.id, created: true, amount }
}

/**
 * Decide qué período cobra el pago self-service del atleta:
 * 1. La cuota que indica `pickSelfPayCharge`: la más antigua que el alumno aún no avisa.
 * 2. Si no debe nada, el período en curso; si ese ya está pagado, el siguiente sin pagar
 *    (pago adelantado — el cron luego ve la cuota `paid` y avanza sin emitir otra).
 * Sin esto el botón "Pagar cuota" de un atleta al día recalculaba el período en curso, ya
 * pagado, y el insert chocaba con `idx_payments_unique_period` (500 en producción).
 * Llamar ANTES de supersedePendingGatewayPayments, que pasa a `failed` los intentos de
 * pasarela y ocultaría la deuda.
 *
 * Devuelve `{ error }` (no lanza: en producción Next oculta el mensaje de los errores lanzados) si:
 *  - se intenta pagar en línea una cuota ya avisada, que el alumno quizás ya transfirió, o
 *  - la cuota que vio el alumno (`expectedPaymentId`) ya no es la que corresponde cobrar: sin esto,
 *    un envío repetido o una pantalla vieja dejaría el comprobante en la cuota siguiente.
 */
async function resolveSelfPayPeriod(
  supabase: ReturnType<typeof createAdminClient>,
  params: {
    clubId: string
    athleteId: string
    planId: string
    cycle: BillingCycle
    anchorDay: number
    refStart: Date | null
    now: Date
    method: string
    expectedPaymentId?: string | null
  },
): Promise<{ periodStart: Date; periodStartStr: string; periodEndStr: string | null } | { error: string }> {
  const { clubId, athleteId, planId, cycle, anchorDay, refStart, now, method, expectedPaymentId } = params

  const { data: owedRows, error: owedErr } = await supabase
    .from('payments')
    .select('id, status, payment_method, plan_id, period_start, period_end')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .eq('plan_id', planId)
    .not('period_start', 'is', null)
    .in('status', ['pending', 'overdue'])
  // Sin esta lista no se sabe si hay deuda: seguir cobraría un período adelantado.
  if (owedErr) throw new Error('No se pudieron leer tus cuotas pendientes')

  const charge = pickSelfPayCharge(owedRows ?? [], planId)
  if (expectedPaymentId && charge?.payment.id !== expectedPaymentId) {
    return { error: 'Esta cuota cambió de estado. Revisa la cuota y el monto antes de volver a pagar.' }
  }
  if (charge?.inReview && !isOfflinePaymentMethod(method)) {
    return { error: 'Ya avisaste el pago de esta cuota y está en revisión. No se cobró nada.' }
  }

  const owed = charge?.payment
  if (owed?.period_start) {
    const periodStartStr = String(owed.period_start).slice(0, 10)
    const periodStart = parseYmd(periodStartStr)
    const end = owed.period_end ? parseYmd(String(owed.period_end).slice(0, 10)) : calculatePeriodEnd(periodStart, cycle)
    return { periodStart, periodStartStr, periodEndStr: end ? ymdFromDate(end) : null }
  }

  let { periodStart } = calculatePeriodStartForPayment(anchorDay, now, cycle, refStart)

  const { data: paidRows } = await supabase
    .from('payments')
    .select('period_start')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .eq('plan_id', planId)
    .eq('status', 'paid')
    .gte('period_start', ymdFromDate(periodStart))
  const paid = new Set((paidRows ?? []).map((r) => String(r.period_start).slice(0, 10)))

  for (let i = 0; i < 36 && paid.has(ymdFromDate(periodStart)); i++) {
    const next = calculateNextPeriodStart(periodStart, cycle)
    if (!next) break
    periodStart = next
  }

  const periodEnd = calculatePeriodEnd(periodStart, cycle)
  return {
    periodStart,
    periodStartStr: ymdFromDate(periodStart),
    periodEndStr: periodEnd ? ymdFromDate(periodEnd) : null,
  }
}

export async function createFlowCheckoutForSelfPayment(params?: { expectedPaymentId?: string | null }) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  const { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()
  if (!athlete) throw new Error('No se encontró tu perfil de atleta')

  const { data: clubRow } = await supabase
    .from('clubs')
    .select('settings')
    .eq('id', clubId)
    .single()
  const settings = (clubRow?.settings ?? {}) as Record<string, unknown>
  const enabledIds = getEnabledPaymentMethodIdsFromClubSettings(settings)
  assertPaymentMethodEnabled(enabledIds, 'flow')

  const flowConfig = resolveFlowConfigFromSettings(settings)
  if (!flowConfig) {
    throw new Error('El pago con Flow no está disponible por ahora. Elige otro medio o avisa a tu club.')
  }

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('id, plan_id, billing_anchor_day, current_period_start, plans(id, name, price, billing_cycle)')
    .eq('club_id', clubId)
    .eq('athlete_id', athlete.id)
    .eq('status', 'active')
    .maybeSingle()
  if (!subscription) throw new Error('No se encontró una suscripción activa. Contacta al club.')

  const plansData = subscription.plans as unknown
  const plan = Array.isArray(plansData)
    ? plansData[0]
    : (plansData as { id: string; name: string; price: number; billing_cycle: string } | null)
  if (!plan) throw new Error('No se encontró el plan asociado a tu suscripción')

  const now = nowInTimeZone(await getClubTimeZone())
  const todayStr = ymdFromDate(now)
  const cycle = plan.billing_cycle as BillingCycle
  const refStart = subscription.current_period_start
    ? parseYmd(subscription.current_period_start as string)
    : null
  const anchorDay = subscription.billing_anchor_day ?? getBillingAnchorDay(now)
  const target = await resolveSelfPayPeriod(supabase, {
    clubId,
    athleteId: athlete.id,
    planId: plan.id,
    cycle,
    anchorDay,
    refStart,
    now,
    method: 'flow',
    expectedPaymentId: params?.expectedPaymentId,
  })
  if ('error' in target) return { error: target.error }
  const { periodStart, periodStartStr, periodEndStr } = target
  const month = periodStart.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  const concept = `${plan.name} – ${month}`

  // Cierra intentos de pasarela previos abandonados antes de crear el nuevo.
  await supersedePendingGatewayPayments(supabase, clubId, athlete.id)

  const { id: paymentId, created: createdPayment, amount: chargeAmount } = await ensureSelfPayPayment(supabase, {
    clubId,
    athleteId: athlete.id,
    planId: plan.id,
    subscriptionId: subscription.id,
    concept,
    amount: Number(plan.price),
    dueDate: todayStr,
    method: 'flow',
    periodStartStr,
    periodEndStr,
    reuse: 'keep_debt',
  })

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
  const commerceOrder = `pay_${paymentId}`
  try {
    const created = await createFlowPayment(flowConfig, {
      commerceOrder,
      subject: concept.slice(0, 90),
      currency: 'CLP',
      amount: chargeAmount,
      email,
      urlConfirmation: `${baseUrl}/api/webhooks/flow`,
      urlReturn: `${baseUrl}/api/payments/flow/return`,
    })

    // En una cuota preexistente solo se liga el intento (token); sus notas (comprobante,
    // descuentos anotados por el admin) no se pisan.
    await supabase
      .from('payments')
      .update({
        transaction_id: created.token,
        ...(createdPayment ? { notes: `Flow order: ${commerceOrder}` } : {}),
      })
      .eq('id', paymentId)
      .eq('club_id', clubId)

    // No revalidar: el cliente navega de inmediato a Flow. Un revalidatePath dispara un
    // refetch del RSC que la navegación aborta ("Load failed" en Safari) → crashea antes
    // de redirigir. La página es force-dynamic y se recarga al volver.
    return { checkoutUrl: created.checkoutUrl }
  } catch (e) {
    if (createdPayment) {
      await supabase.from('payments').delete().eq('id', paymentId).eq('club_id', clubId)
    }
    throw e
  }
}

export async function createMercadoPagoCheckoutForSelfPayment(params?: { expectedPaymentId?: string | null }) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = (user.emailAddresses[0]?.emailAddress ?? '').trim().toLowerCase() || null
  if (!email) throw new Error('No se encontró un email asociado a tu cuenta')

  const { data: athlete } = await supabase
    .from('athletes')
    .select('id')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .is('archived_at', null)
    .maybeSingle()
  if (!athlete) throw new Error('No se encontró tu perfil de atleta')

  const { data: clubRow } = await supabase
    .from('clubs')
    .select('settings')
    .eq('id', clubId)
    .single()
  const settings = (clubRow?.settings ?? {}) as Record<string, unknown>
  const enabledIds = getEnabledPaymentMethodIdsFromClubSettings(settings)
  assertPaymentMethodEnabled(enabledIds, 'mercadopago')

  const mpConfig = resolveMercadoPagoConfigFromSettings(settings)
  if (!mpConfig) {
    throw new Error('El pago con Mercado Pago no está disponible por ahora. Elige otro medio o avisa a tu club.')
  }

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('id, plan_id, billing_anchor_day, current_period_start, plans(id, name, price, billing_cycle)')
    .eq('club_id', clubId)
    .eq('athlete_id', athlete.id)
    .eq('status', 'active')
    .maybeSingle()
  if (!subscription) throw new Error('No se encontró una suscripción activa. Contacta al club.')

  const plansData = subscription.plans as unknown
  const plan = Array.isArray(plansData)
    ? plansData[0]
    : (plansData as { id: string; name: string; price: number; billing_cycle: string } | null)
  if (!plan) throw new Error('No se encontró el plan asociado a tu suscripción')

  const now = nowInTimeZone(await getClubTimeZone())
  const todayStr = ymdFromDate(now)
  const cycle = plan.billing_cycle as BillingCycle
  const refStart = subscription.current_period_start
    ? parseYmd(subscription.current_period_start as string)
    : null
  const anchorDay = subscription.billing_anchor_day ?? getBillingAnchorDay(now)
  const target = await resolveSelfPayPeriod(supabase, {
    clubId,
    athleteId: athlete.id,
    planId: plan.id,
    cycle,
    anchorDay,
    refStart,
    now,
    method: 'mercadopago',
    expectedPaymentId: params?.expectedPaymentId,
  })
  if ('error' in target) return { error: target.error }
  const { periodStart, periodStartStr, periodEndStr } = target
  const month = periodStart.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  const concept = `${plan.name} – ${month}`

  // Cierra intentos de pasarela previos abandonados antes de crear el nuevo.
  await supersedePendingGatewayPayments(supabase, clubId, athlete.id)

  const { id: paymentId, created: createdPayment, amount: chargeAmount } = await ensureSelfPayPayment(supabase, {
    clubId,
    athleteId: athlete.id,
    planId: plan.id,
    subscriptionId: subscription.id,
    concept,
    amount: Number(plan.price),
    dueDate: todayStr,
    method: 'mercadopago',
    periodStartStr,
    periodEndStr,
    reuse: 'keep_debt',
  })

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
  const externalReference = `pay_${paymentId}`
  try {
    const pref = await createMercadoPagoPreference(mpConfig, {
      externalReference,
      title: concept,
      amount: chargeAmount,
      payerEmail: email,
      backUrl: `${baseUrl}/api/payments/mercadopago/return`,
      notificationUrl: `${baseUrl}/api/webhooks/mercadopago?ext=${encodeURIComponent(externalReference)}`,
    })

    // En una cuota preexistente solo se liga el intento; sus notas no se pisan.
    await supabase
      .from('payments')
      .update({
        transaction_id: pref.id,
        ...(createdPayment ? { notes: `MercadoPago order: ${externalReference}` } : {}),
      })
      .eq('id', paymentId)
      .eq('club_id', clubId)

    // No revalidar: el cliente navega de inmediato a MercadoPago. Un revalidatePath dispara
    // un refetch del RSC que la navegación aborta ("Load failed" en Safari) → crashea antes
    // de redirigir. La página es force-dynamic y se recarga al volver.
    return { initPoint: pref.initPoint }
  } catch (e) {
    if (createdPayment) {
      await supabase.from('payments').delete().eq('id', paymentId).eq('club_id', clubId)
    }
    throw e
  }
}
