import { createAdminClient } from '@/lib/supabase/admin'
import {
  calculateNextPeriodStart,
  calculatePeriodEnd,
  calculatePeriodStartForPayment,
  getBillingAnchorDay,
  getBillingPolicyFromSettings,
  getRemindersEnabledFromSettings,
  nowInTimeZone,
  todayYmd,
  ymdFromDate,
  parseYmd,
  type BillingCycle,
  type BillingPolicy,
} from '@/lib/billing-utils'
import { ONLINE_GATEWAY_IDS } from '@/lib/payment-methods'
import { awaitsValidation } from '@/lib/payment-status'
import { one } from '@/lib/supabase/one'
import { sendPaymentReminderEmail } from '@/lib/email'
import { logPaymentReminder } from '@/lib/payment-reminders'
import { getAutoTemplate, resolveAutoEmail } from '@/lib/auto-templates'

type CronResult = {
  clubsProcessed: number
  paymentsGenerated: number
  overdueSynced: number
  gatewayFailed: number
  subscriptionsExpired: number
}

/** Marca pagos pendientes vencidos como overdue (excluye pasarelas online). */
export async function syncOverduePaymentsForClub(clubId: string, timeZone?: string | null): Promise<number> {
  const supabase = createAdminClient()
  const today = todayYmd(timeZone)
  const gatewayFilter = ONLINE_GATEWAY_IDS.join(',')

  const { count, error } = await supabase
    .from('payments')
    .update({ status: 'overdue' })
    .eq('club_id', clubId)
    .eq('status', 'pending')
    .lt('due_date', today)
    .or(`payment_method.is.null,payment_method.not.in.(${gatewayFilter})`)

  if (error) throw new Error(error.message)
  return count ?? 0
}

/**
 * Marca intentos de pasarela vencidos como failed (no deben quedar como mora).
 *
 * Solo alcanza a las filas que CREÓ un checkout (su `payment_method` es la pasarela). Una cuota
 * emitida por el cron sobre la que el alumno intentó pagar conserva su medio original y nunca
 * entra aquí: si entrara, la deuda del período desaparecería (ver `ensureSelfPayPayment`).
 */
export async function failStaleGatewayPaymentsForClub(clubId: string, timeZone?: string | null): Promise<number> {
  const supabase = createAdminClient()
  const today = todayYmd(timeZone)

  const { count, error } = await supabase
    .from('payments')
    .update({
      status: 'failed',
      notes: 'Intento de pago por pasarela expirado (cron)',
    })
    .eq('club_id', clubId)
    .in('status', ['pending', 'overdue'])
    .lt('due_date', today)
    .in('payment_method', [...ONLINE_GATEWAY_IDS])

  if (error) throw new Error(error.message)
  return count ?? 0
}

/** Genera cuotas pendientes para suscripciones cuyo next_billing_date ya llegó. */
export async function generateDuePaymentsForClub(
  clubId: string,
  policy: BillingPolicy = 'suspend',
  timeZone?: string | null,
): Promise<number> {
  const supabase = createAdminClient()
  const today = todayYmd(timeZone)
  let created = 0

  const { data: subs } = await supabase
    .from('subscriptions')
    .select(`
      id, athlete_id, plan_id, next_billing_date, current_period_end,
      billing_anchor_day,
      plans (id, name, price, billing_cycle),
      athletes (archived_at)
    `)
    .eq('club_id', clubId)
    .eq('status', 'active')
    .not('next_billing_date', 'is', null)
    .lte('next_billing_date', today)

  for (const sub of subs ?? []) {
    const nextBilling = sub.next_billing_date as string
    if (!nextBilling) continue

    // Ficha archivada (p. ej. pasó a ser del equipo): su plan termina aquí, en vez de seguir emitiendo cuotas.
    if (one<{ archived_at: string | null }>(sub.athletes)?.archived_at) {
      await supabase.from('subscriptions').update({ status: 'cancelled' }).eq('id', sub.id).eq('club_id', clubId)
      continue
    }

    const plansData = sub.plans as unknown
    const plan = Array.isArray(plansData)
      ? plansData[0]
      : (plansData as { id: string; name: string; price: number; billing_cycle: string } | null)
    if (!plan || !plan.price) continue

    // Política "No acumular": si ya hay una cuota vencida de este plan sin pagar, no generamos
    // la del período siguiente (se corta la acumulación; el alumno queda con la cuota vencida y
    // bloqueado hasta regularizar). En "Acumular" se genera igual y la deuda se apila.
    if (policy === 'suspend') {
      const { count: overdueForPlan } = await supabase
        .from('payments')
        .select('id', { count: 'exact', head: true })
        .eq('club_id', clubId)
        .eq('athlete_id', sub.athlete_id)
        .eq('plan_id', plan.id)
        .eq('status', 'overdue')
      if ((overdueForPlan ?? 0) > 0) continue
    }

    const periodStartStr = nextBilling.slice(0, 10)
    const cycle = plan.billing_cycle as BillingCycle
    const periodStart = parseYmd(periodStartStr)
    const periodEnd = calculatePeriodEnd(periodStart, cycle)
    const periodEndStr = periodEnd ? ymdFromDate(periodEnd) : null

    const { data: existing } = await supabase
      .from('payments')
      .select('id')
      .eq('club_id', clubId)
      .eq('athlete_id', sub.athlete_id)
      .eq('period_start', periodStartStr)
      .in('status', ['pending', 'overdue', 'paid'])
      .maybeSingle()

    if (existing) {
      const nextStart = calculateNextPeriodStart(periodStart, cycle)
      if (nextStart) {
        await supabase
          .from('subscriptions')
          .update({
            next_billing_date: ymdFromDate(nextStart),
            current_period_start: periodStartStr,
            current_period_end: periodEndStr,
            end_date: periodEndStr,
          })
          .eq('id', sub.id)
          .eq('club_id', clubId)
      }
      continue
    }

    const month = periodStart.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
    const { error: insertErr } = await supabase.from('payments').insert({
      club_id: clubId,
      athlete_id: sub.athlete_id,
      plan_id: plan.id,
      subscription_id: sub.id,
      concept: `${plan.name} – ${month}`,
      amount: plan.price,
      status: 'pending',
      // Una cuota nunca nace vencida. Si se emite tarde (el cron estuvo caído, se sanearon anclas
      // o la suscripción revivió al regularizar una deuda vieja), vence el día en que se emite:
      // el alumno no puede estar en mora —ni bloqueado— por una cuota que todavía no existía.
      due_date: periodStartStr < today ? today : periodStartStr,
      period_start: periodStartStr,
      period_end: periodEndStr,
    })

    if (insertErr) continue

    const nextStart = calculateNextPeriodStart(periodStart, cycle)
    await supabase
      .from('subscriptions')
      .update({
        next_billing_date: nextStart ? ymdFromDate(nextStart) : null,
        current_period_start: periodStartStr,
        current_period_end: periodEndStr,
        end_date: periodEndStr,
      })
      .eq('id', sub.id)
      .eq('club_id', clubId)

    created++
  }

  return created
}

/** Días de gracia tras el fin de período antes de expirar (coherente con determineSubscriptionStatus). */
const EXPIRY_GRACE_DAYS = 3

/**
 * Expira suscripciones activas cuyo período terminó hace más de EXPIRY_GRACE_DAYS.
 * La ventana de gracia es clave: sin ella el cron expiraba el mismo día que emitía la nueva
 * cuota (next_billing_date = current_period_end + 1), dejando al atleta al día sin una
 * suscripción `active` y por tanto bloqueado de pagar por self-service. Con gracia, la
 * suscripción sigue `active` durante la gracia para que pueda renovar.
 */
export async function expireSubscriptionsForClub(clubId: string, timeZone?: string | null): Promise<number> {
  const supabase = createAdminClient()

  const graceCutoff = nowInTimeZone(timeZone)
  graceCutoff.setDate(graceCutoff.getDate() - EXPIRY_GRACE_DAYS)
  const cutoff = ymdFromDate(graceCutoff)

  const { count, error } = await supabase
    .from('subscriptions')
    .update({ status: 'expired' })
    .eq('club_id', clubId)
    .eq('status', 'active')
    .not('current_period_end', 'is', null)
    .lt('current_period_end', cutoff)

  if (error) throw new Error(error.message)
  return count ?? 0
}

/**
 * Saneo de anclas de facturación. Las suscripciones activas con `next_billing_date = NULL`
 * (creadas antes de que createSubscription poblara las anclas) eran INVISIBLES para el cron:
 * nunca se generaba su cuota → el atleta aparecía "al día" sin pagar hace meses. Aquí les
 * asignamos anclas apuntando al PERÍODO ACTUAL (no retroactivo: no se inventan meses viejos),
 * para que generateDuePaymentsForClub las empiece a facturar desde este mes en adelante.
 * Idempotente: tras la primera corrida ya no quedan subs en NULL.
 */
export async function backfillMissingBillingAnchorsForClub(clubId: string, timeZone?: string | null): Promise<number> {
  const supabase = createAdminClient()
  let fixed = 0

  const { data: subs } = await supabase
    .from('subscriptions')
    .select('id, athlete_id, start_date, billing_anchor_day, current_period_start, plans (billing_cycle, price)')
    .eq('club_id', clubId)
    .eq('status', 'active')
    .is('next_billing_date', null)

  const now = nowInTimeZone(timeZone)
  for (const sub of subs ?? []) {
    const plansData = sub.plans as unknown
    const plan = Array.isArray(plansData)
      ? plansData[0]
      : (plansData as { billing_cycle: string; price: number } | null)
    if (!plan || !plan.price) continue // plan gratis o sin plan: no se factura

    const cycle = plan.billing_cycle as BillingCycle
    if (cycle === 'single') continue // pago único: no es recurrente, no lleva next_billing_date

    const refDate = sub.start_date ? parseYmd(sub.start_date as string) : now
    const anchorDay = sub.billing_anchor_day ?? getBillingAnchorDay(refDate)
    const refStart = sub.current_period_start ? parseYmd(sub.current_period_start as string) : null
    const { periodStart, periodEnd } = calculatePeriodStartForPayment(anchorDay, now, cycle, refStart)
    const periodStartStr = ymdFromDate(periodStart)
    const periodEndStr = periodEnd ? ymdFromDate(periodEnd) : null

    const { error } = await supabase
      .from('subscriptions')
      .update({
        billing_anchor_day: anchorDay,
        current_period_start: periodStartStr,
        current_period_end: periodEndStr,
        // next_billing_date = inicio del período actual → generateDuePayments emite la cuota de
        // este período en la misma corrida (y luego avanza al siguiente mes).
        next_billing_date: periodStartStr,
      })
      .eq('id', sub.id)
      .eq('club_id', clubId)
    if (!error) fixed++
  }

  return fixed
}

const REMINDER_OFFSETS = [-3, 1, 7, 15] // días relativos al vencimiento (negativo = antes de vencer)
/** Anticipación del aviso de próxima cuota: el offset negativo de `REMINDER_OFFSETS`. */
const UPCOMING_REMINDER_DAYS = 3

type ReminderAthlete = {
  name?: string | null
  email?: string | null
  status?: string | null
  archived_at?: string | null
}

/**
 * ¿Le corresponde un cobro automático? No a quien salió del club (archivado/inactivo) ni a quien
 * está suspendido: la suspensión pausa la facturación (lesión, viaje) y no tiene sentido seguir
 * insistiéndole por correo. El cobro manual desde el panel sigue disponible para esos casos.
 */
function canReceiveAutoReminder(athlete: ReminderAthlete | null): athlete is ReminderAthlete {
  if (!athlete || athlete.archived_at) return false
  return athlete.status !== 'suspended' && athlete.status !== 'inactive'
}

/**
 * Envía recordatorios de pago por correo en offsets EXACTOS respecto al vencimiento: 3 días antes,
 * y 1/7/15 días de mora. Al ejecutarse una vez al día, el match exacto garantiza un solo envío por
 * offset sin necesidad de trackear estado (sin columna extra). Solo si el club activó recordatorios;
 * best-effort (un fallo de correo no interrumpe el cron).
 */
export async function sendPaymentRemindersForClub(clubId: string, timeZone?: string | null): Promise<number> {
  const supabase = createAdminClient()
  const { data: club } = await supabase
    .from('clubs')
    .select('name, slug, logo_url, primary_color, settings')
    .eq('id', clubId)
    .single()

  const settings = (club?.settings ?? {}) as Record<string, unknown>
  if (!getRemindersEnabledFromSettings(settings)) return 0
  // Además del toggle general de recordatorios, respeta si el club desactivó esta plantilla.
  if (!getAutoTemplate(settings, 'payment_reminder').enabled) return 0

  const ps = (settings.payment_settings ?? {}) as { bank_info?: { email?: string }; cash_instructions?: string }
  const clubEmail = ps.bank_info?.email ?? null
  const cashInstructions = ps.cash_instructions || undefined
  const clubName = club?.name ?? 'tu academia'
  const today = todayYmd(timeZone)
  const todayMs = parseYmd(today).getTime()

  let sent = 0

  /** Arma y envía un recordatorio; registra el envío en la bitácora del alumno. */
  const sendReminder = async (r: {
    athleteId: string
    paymentId: string | null
    athlete: ReminderAthlete
    planName?: string | null
    amount: number
    due: string
  }) => {
    const to = r.athlete.email?.trim()
    if (!to) return
    const athleteName = r.athlete.name ?? 'Atleta'
    const montoFmt = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(r.amount)
    const dueFmt = parseYmd(r.due).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })
    const tpl = resolveAutoEmail(settings, 'payment_reminder', {
      nombre: athleteName,
      club: clubName,
      plan: r.planName ?? '',
      monto: montoFmt,
      fecha_vencimiento: dueFmt,
    })
    if (!tpl) return

    try {
      await sendPaymentReminderEmail({
        to,
        athleteName,
        clubName,
        clubSlug: club?.slug ?? '',
        amount: r.amount,
        dueDate: r.due,
        planName: r.planName ?? undefined,
        paymentInstructions: cashInstructions,
        logoUrl: club?.logo_url ?? null,
        brandColor: club?.primary_color ?? null,
        replyTo: clubEmail,
        subjectOverride: tpl.subject,
        introOverride: tpl.intro,
        buttonOverride: tpl.button ?? undefined,
        showDetails: tpl.showDetails,
      })
      sent++
      // Bitácora por alumno: permite ver en la ficha/lista cuándo se le insistió por última vez.
      await logPaymentReminder(supabase, clubId, {
        athleteId: r.athleteId,
        paymentId: r.paymentId,
        source: 'cron',
        status: 'sent',
        amount: r.amount,
        dueDate: r.due,
      })
    } catch (err) {
      console.error('[sendPaymentRemindersForClub] error (no bloqueante):', err instanceof Error ? err.message : err)
    }
  }

  // 1) Cuotas ya emitidas: 3 días antes del vencimiento (solo aplica a cuotas creadas a mano con
  //    vencimiento futuro) y a 1/7/15 días de mora.
  const { data: payments } = await supabase
    .from('payments')
    .select('id, athlete_id, amount, due_date, status, payment_method, notes, plans(name), athletes(name, email, status, archived_at)')
    .eq('club_id', clubId)
    .in('status', ['pending', 'overdue'])
    .not('due_date', 'is', null)

  for (const p of payments ?? []) {
    if (awaitsValidation(p)) continue // ya avisó que transfirió: le toca al club confirmarlo
    const due = (p.due_date as string).slice(0, 10)
    const offset = Math.round((todayMs - parseYmd(due).getTime()) / 86400000)
    if (!REMINDER_OFFSETS.includes(offset)) continue

    const athlete = (Array.isArray(p.athletes) ? p.athletes[0] : p.athletes) as ReminderAthlete | null
    if (!canReceiveAutoReminder(athlete)) continue
    const plan = (Array.isArray(p.plans) ? p.plans[0] : p.plans) as { name?: string } | null

    await sendReminder({
      athleteId: p.athlete_id as string,
      paymentId: p.id as string,
      athlete,
      planName: plan?.name,
      amount: Number(p.amount ?? 0),
      due,
    })
  }

  // 2) Próxima cuota. Las cuotas del cron se crean el mismo día en que vencen, así que el aviso
  //    de "3 días antes" de arriba nunca calzaba con ellas: el alumno recién se enteraba ya en
  //    mora. El aviso previo sale de la suscripción, cuyo próximo cobro es en 3 días.
  const upcomingDate = nowInTimeZone(timeZone)
  upcomingDate.setDate(upcomingDate.getDate() + UPCOMING_REMINDER_DAYS)
  const upcoming = ymdFromDate(upcomingDate)

  const { data: upcomingSubs } = await supabase
    .from('subscriptions')
    .select('athlete_id, plans(name, price), athletes(name, email, status, archived_at)')
    .eq('club_id', clubId)
    .eq('status', 'active')
    .eq('next_billing_date', upcoming)

  for (const sub of upcomingSubs ?? []) {
    const athlete = (Array.isArray(sub.athletes) ? sub.athletes[0] : sub.athletes) as ReminderAthlete | null
    if (!canReceiveAutoReminder(athlete)) continue
    const plan = (Array.isArray(sub.plans) ? sub.plans[0] : sub.plans) as { name?: string; price?: number } | null
    const amount = Number(plan?.price ?? 0)
    if (!(amount > 0)) continue // plan gratuito: no hay nada que cobrar

    // No duplicar: si ya existe la cuota de ese período (pagada por adelantado, o creada a mano y
    // avisada en el paso 1) o el alumno arrastra mora (ya recibe los avisos de atraso), se omite.
    const { count: blocking } = await supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('athlete_id', sub.athlete_id)
      .in('status', ['pending', 'overdue', 'paid'])
      .or(`status.eq.overdue,period_start.eq.${upcoming}`)
    if ((blocking ?? 0) > 0) continue

    await sendReminder({
      athleteId: sub.athlete_id as string,
      paymentId: null,
      athlete,
      planName: plan?.name,
      amount,
      due: upcoming,
    })
  }

  return sent
}

export async function runBillingCronForClub(clubId: string): Promise<Omit<CronResult, 'clubsProcessed'>> {
  const supabase = createAdminClient()
  const { data: clubRow } = await supabase.from('clubs').select('settings, timezone').eq('id', clubId).single()
  const policy = getBillingPolicyFromSettings((clubRow?.settings ?? {}) as Record<string, unknown>)
  // "Hoy" es el día calendario del club, no el de UTC (ver `nowInTimeZone`).
  const timeZone = (clubRow?.timezone as string | null | undefined) ?? null

  await backfillMissingBillingAnchorsForClub(clubId, timeZone)
  const paymentsGenerated = await generateDuePaymentsForClub(clubId, policy, timeZone)
  const overdueSynced = await syncOverduePaymentsForClub(clubId, timeZone)
  const gatewayFailed = await failStaleGatewayPaymentsForClub(clubId, timeZone)
  // "Acumular": nunca vencer por impago (la sub sigue activa acumulando deuda).
  // "No acumular": vencer normal tras la gracia → deja de facturar.
  const subscriptionsExpired = policy === 'accumulate' ? 0 : await expireSubscriptionsForClub(clubId, timeZone)
  // Recordatorios por correo (después de sincronizar mora, para usar estados actualizados).
  await sendPaymentRemindersForClub(clubId, timeZone)
  return { paymentsGenerated, overdueSynced, gatewayFailed, subscriptionsExpired }
}

export async function runBillingCronForAllClubs(): Promise<CronResult> {
  const supabase = createAdminClient()
  const { data: clubs, error } = await supabase.from('clubs').select('id')
  if (error) throw new Error(error.message)

  const totals: CronResult = {
    clubsProcessed: 0,
    paymentsGenerated: 0,
    overdueSynced: 0,
    gatewayFailed: 0,
    subscriptionsExpired: 0,
  }

  for (const club of clubs ?? []) {
    try {
      const result = await runBillingCronForClub(club.id)
      totals.clubsProcessed++
      totals.paymentsGenerated += result.paymentsGenerated
      totals.overdueSynced += result.overdueSynced
      totals.gatewayFailed += result.gatewayFailed
      totals.subscriptionsExpired += result.subscriptionsExpired
    } catch (e) {
      console.error(`[billing-cron] club ${club.id} failed:`, e)
    }
  }

  return totals
}
