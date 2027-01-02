/**
 * Qué pasa con el cobro cuando una persona se suspende, se reactiva o se da de baja. Lo comparten el panel y la conexión
 * con Claude (`src/lib/mcp`).
 *
 * No comprueba permisos: eso le toca a quien lo llama. Por eso no vive en un archivo de acciones del servidor, donde
 * toda función exportada se puede llamar desde el navegador.
 */

import { getClubInfoById } from '@/lib/actions/club-context'
import { resolveAutoEmail } from '@/lib/auto-templates'
import { calculateNextPeriodStart, calculatePeriodStartForPayment, getBillingAnchorDay, nowInTimeZone, ymdFromDate, type BillingCycle } from '@/lib/billing-utils'
import { timeZoneOfClub } from '@/lib/club-timezone'
import { sendMembershipStatusEmail } from '@/lib/email'
import { cancelPriorSubscriptions } from '@/lib/subscription-activation'
import type { createAdminClient } from '@/lib/supabase/admin'

type SupabaseAdmin = ReturnType<typeof createAdminClient>

/** `notifyAthlete: false` no envía el correo que avisa del cambio. */
type NotifyOptions = { notifyAthlete?: boolean }

/**
 * Avisa al alumno por correo de un cambio en su membresía: suspensión (pausa temporal), baja del
 * club o reactivación. Best-effort: cualquier fallo se loguea pero nunca revierte el cambio de estado,
 * y respeta la plantilla automática del club (si la desactivó, no se envía nada).
 */
export async function notifyMembershipChange(
  supabase: SupabaseAdmin,
  clubId: string,
  athleteId: string,
  variant: 'suspended' | 'cancelled' | 'reactivated',
) {
  try {
    const { data: athlete } = await supabase
      .from('athletes')
      .select('name, email')
      .eq('id', athleteId)
      .eq('club_id', clubId)
      .maybeSingle()
    const to = athlete?.email?.trim()
    if (!to) return // sin email registrado: no se envía

    const { data: sub } = await supabase
      .from('subscriptions')
      .select('plans(name)')
      .eq('club_id', clubId)
      .eq('athlete_id', athleteId)
      .order('start_date', { ascending: false })
      .limit(1)
      .maybeSingle()
    const plansData = sub?.plans as unknown
    const plan = Array.isArray(plansData) ? plansData[0] : (plansData as { name?: string } | null)
    const planName = plan?.name ?? undefined

    const clubInfo = await getClubInfoById(clubId)
    const effectiveDate = new Date().toLocaleDateString('es-CL', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })

    const tpl = resolveAutoEmail(
      clubInfo.settings,
      variant === 'suspended'
        ? 'membership_suspended'
        : variant === 'reactivated'
          ? 'membership_reactivated'
          : 'membership_cancelled',
      {
        nombre: athlete?.name ?? 'Atleta',
        club: clubInfo.name,
        plan: planName ?? '',
        fecha: effectiveDate,
      },
    )
    if (!tpl) return // el club desactivó este correo automático

    await sendMembershipStatusEmail({
      variant,
      to,
      athleteName: athlete?.name ?? 'Atleta',
      clubName: clubInfo.name,
      clubSlug: clubInfo.slug,
      planName,
      effectiveDate,
      logoUrl: clubInfo.logo_url,
      brandColor: clubInfo.primary_color,
      replyTo: clubInfo.email,
      subjectOverride: tpl.subject,
      introOverride: tpl.intro,
      buttonOverride: tpl.button ?? undefined,
      showDetails: tpl.showDetails,
    })
  } catch (err) {
    console.error('[notifyMembershipChange] error (no bloqueante):', err instanceof Error ? err.message : err)
  }
}

/** Pausa la facturación: la suscripción activa pasa a 'paused', que el cron ignora. */
async function pauseSubscriptions(supabase: SupabaseAdmin, clubId: string, athleteIds: string[]) {
  if (athleteIds.length === 0) return
  await supabase
    .from('subscriptions')
    .update({ status: 'paused' })
    .eq('club_id', clubId)
    .in('athlete_id', athleteIds)
    .eq('status', 'active')
}

/**
 * Reanuda la suscripción pausada de un alumno, realineando el ciclo al período actual: el tiempo
 * en pausa no se cobra y el próximo cobro cae en su día de cobro del período siguiente.
 */
async function resumePausedSubscription(
  supabase: SupabaseAdmin,
  clubId: string,
  athleteId: string,
  timeZone: string,
) {
  const { data: paused } = await supabase
    .from('subscriptions')
    .select('id, billing_anchor_day, plans(billing_cycle)')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .eq('status', 'paused')
    .order('start_date', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!paused) return

  const plansData = paused.plans as unknown
  const plan = Array.isArray(plansData) ? plansData[0] : (plansData as { billing_cycle: string } | null)
  const cycle = (plan?.billing_cycle ?? 'monthly') as BillingCycle
  const now = nowInTimeZone(timeZone)
  const anchorDay = (paused.billing_anchor_day as number | null) ?? getBillingAnchorDay(now)
  const { periodStart, periodEnd } = calculatePeriodStartForPayment(anchorDay, now, cycle, null)
  const periodEndStr = periodEnd ? ymdFromDate(periodEnd) : null
  // `next_billing_date` es el INICIO del próximo período (el cron lo usa como `period_start` de
  // la cuota). Aquí se guardaba el FIN del actual, un día antes: cada reactivación corría el día
  // de cobro un día hacia atrás. Mismo error ya corregido en `setAthleteBillingDay`.
  const nextStart = calculateNextPeriodStart(periodStart, cycle)

  await supabase
    .from('subscriptions')
    .update({
      status: 'active',
      billing_anchor_day: anchorDay,
      current_period_start: ymdFromDate(periodStart),
      current_period_end: periodEndStr,
      end_date: periodEndStr,
      next_billing_date: nextStart ? ymdFromDate(nextStart) : null,
    })
    .eq('id', paused.id)
    .eq('club_id', clubId)
}

/**
 * Efectos de un cambio de estado de membresía, para alumnos cuyo estado YA cambió en la base.
 * Es el único lugar que decide qué pasa con la facturación, así suspender, reactivar o dar de
 * baja se comportan igual desde el menú de la fila, la acción masiva o el formulario de edición.
 * (Antes solo el menú de la fila pausaba la suscripción; por las otras dos vías el alumno quedaba
 * "suspendido" o "inactivo" y el cron le seguía emitiendo cuotas.)
 *
 *  - suspended → pausa la suscripción activa.
 *  - active    → reanuda la suscripción pausada, realineada al período actual.
 *  - inactive  → baja: cancela la suscripción (igual que archivar, pero sin sacar al alumno).
 */
export async function applyMembershipStatusChange(
  supabase: SupabaseAdmin,
  clubId: string,
  athleteIds: string[],
  status: string,
  options: NotifyOptions = {},
) {
  if (athleteIds.length === 0) return

  if (status === 'suspended') {
    await pauseSubscriptions(supabase, clubId, athleteIds)
  } else if (status === 'active') {
    const timeZone = await timeZoneOfClub(clubId)
    for (const athleteId of athleteIds) await resumePausedSubscription(supabase, clubId, athleteId, timeZone)
  } else if (status === 'inactive') {
    for (const athleteId of athleteIds) await cancelPriorSubscriptions(supabase, clubId, athleteId)
  } else {
    return
  }

  if (options.notifyAthlete === false) return
  const variant = status === 'suspended' ? 'suspended' : status === 'active' ? 'reactivated' : 'cancelled'
  for (const athleteId of athleteIds) await notifyMembershipChange(supabase, clubId, athleteId, variant)
}

/**
 * Suspende (pausa temporal: no se emiten cuotas nuevas y la deuda se conserva) o reactiva (se reanuda el plan en pausa,
 * sin cobrar el tiempo que estuvo suspendido).
 */
export async function setMembership(
  supabase: SupabaseAdmin,
  clubId: string,
  athleteId: string,
  status: 'suspended' | 'active',
  options: NotifyOptions = {},
): Promise<void> {
  const { data: changed, error } = await supabase
    .from('athletes')
    .update({ status })
    .eq('id', athleteId)
    .eq('club_id', clubId)
    .neq('status', status)
    .select('id')
  if (error) throw new Error(error.message)

  if (changed.length > 0) {
    await applyMembershipStatusChange(supabase, clubId, [athleteId], status, options)
  } else if (status === 'suspended') {
    // Ya figuraba suspendido (p. ej. por una vía que antes no pausaba): asegurar la pausa igual.
    await pauseSubscriptions(supabase, clubId, [athleteId])
  } else {
    // Ya figuraba activo pero con la suscripción aún pausada: reanudarla igual.
    await resumePausedSubscription(supabase, clubId, athleteId, await timeZoneOfClub(clubId))
  }
}
