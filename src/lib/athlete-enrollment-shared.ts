/**
 * Constantes y tipos del flujo de enrollment / portal atleta.
 * Deben vivir fuera de `athlete-enrollment.ts` (`"use server"`) porque Next.js
 * solo permite exportar funciones async desde archivos de server actions.
 */

/** Días de gracia de un plan que no los trae: con cuántos días de atraso se limita el portal. */
export const DEFAULT_GRACE_DAYS = 3

/**
 * ¿El atraso ya agotó los días de gracia del plan? Desde ahí el portal queda limitado a los pagos,
 * la suscripción y el cambio de plan. Con 0 se limita al primer día de atraso, nunca antes.
 */
export function graceIsOver(daysPastDue: number, graceDays: number | null | undefined): boolean {
  return daysPastDue >= Math.max(1, graceDays ?? DEFAULT_GRACE_DAYS)
}

export type AthleteFinancialAccessState = {
  /** Primer pago (transferencia / efectivo) sin confirmar por el admin */
  awaitingAdminPaymentConfirmation: boolean
  delinquency: {
    isLate: boolean
    daysPastDue: number
    hardBlocked: boolean
    message: string | null
  }
}

export type OnboardingClub = {
  id: string
  name: string
  slug: string
  sport_type: string | null
  logo_url: string | null
  primary_color: string | null
  // OJO: nunca agregar aquí `settings` completo. Este objeto viaja como prop a componentes
  // cliente y `clubs.settings.payment_settings` contiene las llaves secretas de las pasarelas.
}

export type OnboardingAthlete = {
  id: string
  name: string
  phone: string | null
  birth_date: string | null
  emergency_contact: string | null
  emergency_phone: string | null
  technical_meta: Record<string, unknown> | null
  enrollment_status: string | null
}

export type OnboardingPlanRow = {
  id: string
  name: string
  description: string | null
  price: number
  billing_cycle: string
  session_limit: number | null
  enrollment_fee: number | null
}

export type OnboardingData = {
  needsEnrollmentRequest: boolean
  isPendingApproval: boolean
  isRejected: boolean
  isApproved: boolean
  isTeamSport: boolean
  needsOnboarding: boolean
  needsProfileOnboarding: boolean
  needsPlatformTour: boolean
  hasPendingPayment: boolean
  pendingPaymentPlanName: string | null
  club: OnboardingClub
  /**
   * Medios de pago que el alumno puede usar al inscribirse, ya resueltos en el servidor
   * (habilitados por el club y con cobro operativo). El cliente no recibe la configuración.
   */
  enrollmentPaymentMethodIds: string[]
  bankInfo: {
    bank_name?: string
    account_type?: string
    account_number?: string
    account_holder?: string
    rut?: string
    email?: string
    whatsapp_phone?: string
  } | null
  user: { fullName: string; email: string | null; photoUrl: string | null }
  athlete: OnboardingAthlete | null
  profileComplete: boolean
  tourCompleted: boolean
  hasActiveSubscription: boolean
  plans: OnboardingPlanRow[]
}
