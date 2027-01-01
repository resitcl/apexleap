import { cache } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getClubId, getClubMembershipRole } from '@/lib/actions/club-context'
import { addDaysYmd, startOfDayInTimeZone, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'

const NONE = {
  overduePayments: 0,
  expiringSoonDocs: 0,
  expiringSubscriptions: 0,
  pendingEnrollments: 0,
  pendingEnrollmentPaid: 0,
  paidToday: 0,
}

/** Conteos del menú. Los piden el armazón y el Inicio en la misma carga, por eso van con `cache`. */
export const getSidebarAlerts = cache(async function getSidebarAlerts() {
  let clubId: string
  try {
    clubId = await getClubId()
    if (await getClubMembershipRole() === 'athlete') return NONE
  } catch {
    return NONE
  }

  const supabase = createAdminClient()
  // Días del club, no del servidor: en UTC, desde las 21 h de Chile ya contaba como mañana.
  const timeZone = await getClubTimeZone()
  const today = todayYmd(timeZone)
  const dayStartIso = startOfDayInTimeZone(today, timeZone).toISOString()
  const in7Days = addDaysYmd(today, 7)
  const in30Days = addDaysYmd(today, 30)

  const [paymentsRes, docsRes, subsRes, enrollmentsRes, paidTodayRes, pendingEnrollmentPaidRes] = await Promise.all([
    supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('status', 'overdue'),

    supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      // «Por vencer» y «vencido» se entienden igual que en Documentos: el día en que vence todavía vale.
      .neq('status', 'expired')
      .gte('expiry_date', today)
      .lte('expiry_date', in30Days),

    supabase
      .from('subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('status', 'active')
      .gte('end_date', today)
      .lte('end_date', in7Days),

    supabase
      .from('athletes')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('enrollment_status', 'pending_approval'),

    supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('status', 'paid')
      .gte('paid_at', dayStartIso),

    // Inscripciones ya pagadas de atletas aún pendientes de aprobación.
    supabase
      .from('payments')
      .select('id, athletes!inner(enrollment_status)', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('status', 'paid')
      .ilike('concept', 'Inscripción%')
      .eq('athletes.enrollment_status', 'pending_approval'),
  ])

  return {
    overduePayments:       paymentsRes.count ?? 0,
    expiringSoonDocs:      docsRes.count     ?? 0,
    expiringSubscriptions: subsRes.count     ?? 0,
    pendingEnrollments:    enrollmentsRes.count ?? 0,
    pendingEnrollmentPaid: pendingEnrollmentPaidRes.count ?? 0,
    paidToday:             paidTodayRes.count ?? 0,
  }
})
