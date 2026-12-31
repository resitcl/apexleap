'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { z } from 'zod'
import { getClubId, getClubInfo, getClubSportType, assertClubStaff } from '@/lib/actions/club-context'
import { changeAthleteMeta, sheetFromForm } from '@/lib/athlete-meta'
import { sendInvitationEmail, sendMembershipStatusEmail } from '@/lib/email'
import { archiveAthleteForUser, isRecordOfAccount } from '@/lib/admin-athlete-sync'
import { emailFilter, ilikeExact, sameEmail } from '@/lib/email-match'
import { cancelPriorSubscriptions } from '@/lib/subscription-activation'
import { calculateNextPeriodStart, calculatePeriodStartForPayment, getBillingAnchorDay, nowInTimeZone, todayYmd, ymdFromDate, type BillingCycle } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { resolveAutoEmail, getAutoTemplate, renderTemplateVars } from '@/lib/auto-templates'
import { pickSchemaFields } from '@/lib/safe-update'
import { getAthleteSheet } from '@/lib/athlete-list'
import type { AthleteFilters } from '@/components/athletes/filters'
import { readProfile } from '@/components/athletes/profile/data'
import { profileSheet } from '@/components/athletes/profile/sheet'

const athleteSchema = z.object({
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  phone: z.string().optional(),
  document_number: z.string().optional(),
  birth_date: z.string().optional(),
  emergency_contact: z.string().optional(),
  emergency_phone: z.string().optional(),
  notes: z.string().optional(),
  health_status: z.enum(['healthy', 'injured', 'observation']).default('healthy'),
  status: z.enum(['active', 'inactive', 'suspended']).default('active'),
  technical_meta: z.record(z.unknown()).default({}),
  performance_meta: z.record(z.unknown()).default({}),
  jersey_number: z.number().int().min(1).max(999).nullable().optional(),
  category: z.string().min(1).default('General'),
  category_id: z.string().uuid().optional().nullable(),
})

/** El dato que ya tiene otra ficha. Se devuelve en vez de lanzarse: en producción, el texto de un error lanzado no llega a la pantalla. */
function repeatedField(message: string): string | null {
  if (message.includes('idx_athletes_unique_email')) return 'Ese correo ya está en la ficha de otra persona.'
  if (message.includes('unique') && message.includes('jersey')) return 'Ese número de camiseta ya está en uso en esta categoría.'
  return null
}

/** Quien es solo del equipo no tiene ficha vigente: `cleanupStaffOnlyAthletesForClub` la archiva al abrir la lista. */
const isStaffOnly = (role: string | null) => role === 'admin' || role === 'coach'

export type AthleteInput = z.infer<typeof athleteSchema>

/** Filas de la planilla con todos los alumnos que cumplen los filtros de la lista. */
export async function exportAthletes(filters: AthleteFilters) {
  return getAthleteSheet(filters)
}

/** Filas de la planilla con la ficha de una sola persona. */
export async function exportAthlete(id: string) {
  const [athlete, timeZone, sport] = await Promise.all([getAthleteById(id), getClubTimeZone(), getClubSportType()])
  return profileSheet(readProfile(athlete, timeZone), todayYmd(timeZone), sport)
}

/** Todos los alumnos del club con lo justo para elegirlos de una lista. */
export async function getAthleteNames(): Promise<{ id: string; name: string; status: string; photo_url: string | null }[]> {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()
  return fetchAllRows((from, to) =>
    supabase
      .from('athletes')
      .select('id, name, status, photo_url', { count: 'exact' })
      .eq('club_id', clubId)
      .is('archived_at', null)
      .order('name')
      .order('id')
      .range(from, to),
  )
}

export async function getAthleteById(id: string) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('athletes')
    .select(`
      *,
      subscriptions(*, plans(*)),
      payments(*, plans(id, name, billing_cycle)),
      attendance(id, checked_in_at, is_valid, schedules(name)),
      injuries(*),
      documents(*)
    `)
    .eq('id', id)
    .eq('club_id', clubId)
    // Cada historial, de lo más nuevo a lo más viejo.
    .order('created_at', { referencedTable: 'subscriptions', ascending: false })
    .order('due_date', { referencedTable: 'payments', ascending: false })
    .order('checked_in_at', { referencedTable: 'attendance', ascending: false })
    .order('start_date', { referencedTable: 'injuries', ascending: false })
    .order('created_at', { referencedTable: 'documents', ascending: false })
    .single()

  if (error) throw new Error(error.message)

  // Determinar el rol actual del usuario en el club (si la ficha está vinculada).
  // Útil para mostrar al admin si el "jugador" pasó a staff (admin/coach).
  let clubRole: 'admin' | 'admin_athlete' | 'coach' | 'athlete' | null = null
  const linkedUserId = (data as { user_id?: string | null }).user_id ?? null

  if (linkedUserId) {
    const { data: membership } = await supabase
      .from('user_clubs')
      .select('role')
      .eq('user_id', linkedUserId)
      .eq('club_id', clubId)
      .eq('is_active', true)
      .maybeSingle()

    if (membership?.role) {
      clubRole = membership.role as typeof clubRole
    }

    // Si pasó a un rol staff sin jugador, archivamos la ficha al vuelo
    // para que deje de aparecer en la nómina/asistencia. El banner del page
    // se encarga de comunicar la situación.
    const archivedAt = (data as { archived_at?: string | null }).archived_at ?? null
    if (archivedAt && isStaffOnly(clubRole)) {
      // La de otra persona, como su hijo, se dio de baja aparte: el rol de la cuenta no dice nada de ella.
      if (!(await isRecordOfAccount(data, linkedUserId))) clubRole = null
    } else if (isStaffOnly(clubRole)) {
      const records = await archiveAthleteForUser({ clubId, userId: linkedUserId }).catch((e) => {
        console.error('[getAthleteById] archiveAthleteForUser failed:', e)
      })
      if (records?.archived.includes(data.name)) {
        ;(data as { archived_at?: string | null }).archived_at = new Date().toISOString()
        ;(data as { status?: string }).status = 'inactive'
      } else {
        clubRole = null
      }
    }
  }

  return { ...data, clubRole }
}

/** La ficha dada de baja con ese correo que se puede recuperar. Si hay una vigente, ninguna: el correo repetido se avisa al guardar. */
async function findFormer(supabase: SupabaseAdmin, clubId: string, email: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await supabase
    .from('athletes')
    .select('id, name, email, archived_at')
    .eq('club_id', clubId)
    .ilike('email', ilikeExact(email))
    .order('archived_at', { ascending: false, nullsFirst: true })
  if (error) throw new Error(error.message)

  const records = data.filter((row) => sameEmail(row.email, email))
  if (!records[0]?.archived_at) return null
  for (const { id, name } of records) {
    if (!isStaffOnly((await getAthleteById(id)).clubRole)) return { id, name }
  }
  return null
}

/**
 * Crea la ficha. Si alguien se dio de baja con ese mismo correo no la crea: devuelve la anterior en `former`, para
 * ofrecer recuperarla. Con `asNew` la crea igual, porque una familia puede compartir el correo.
 */
export async function createAthlete(input: AthleteInput, asNew = false): Promise<{
  id?: string
  error?: string
  former?: { id: string; name: string }
}> {
  await assertClubStaff()
  const clubId = await getClubId()
  const parsed = athleteSchema.parse(input)
  const supabase = createAdminClient()

  const email = parsed.email?.trim().toLowerCase() || null
  const former = email && !asNew ? await findFormer(supabase, clubId, email) : null
  if (former) return { former }

  const { data, error } = await supabase
    .from('athletes')
    .insert({
      ...parsed,
      club_id: clubId,
      email,
      // Fecha vacía → NULL (columna DATE): insertar '' lanza un error crudo de Postgres.
      birth_date: parsed.birth_date?.trim() || null,
    })
    .select('id')
    .single()

  if (error) {
    const repeated = repeatedField(error.message)
    if (repeated) return { error: repeated }
    throw new Error(error.message)
  }

  // Enviar email de bienvenida si el alumno tiene email registrado
  if (parsed.email) {
    const clubInfo = await getClubInfo()
    const tpl = resolveAutoEmail(clubInfo.settings, 'welcome', {
      nombre: parsed.name,
      club: clubInfo.name,
    })
    // Solo si el club no desactivó la plantilla de bienvenida.
    if (tpl) {
      // No bloqueamos si el email falla — solo lo registramos
      sendInvitationEmail({
        to: parsed.email,
        athleteName: parsed.name,
        clubName: clubInfo.name,
        clubSlug: clubInfo.slug,
        logoUrl: clubInfo.logo_url,
        brandColor: clubInfo.primary_color,
        replyTo: clubInfo.email,
        subjectOverride: tpl.subject,
        introOverride: tpl.intro,
        buttonOverride: tpl.button ?? undefined,
      }).catch((err) =>
        console.error('[athletes] Error inesperado al enviar invitación:', err)
      )
    }
  }

  revalidatePath('/dashboard/athletes')
  return { id: data.id }
}

export async function updateAthlete(id: string, input: Partial<AthleteInput>): Promise<{ error?: string }> {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  // Lista blanca de columnas: solo los campos del formulario (nunca `club_id`, `user_id`, etc.).
  const safeUpdate = pickSchemaFields(athleteSchema, input)
  // Vacíos → NULL: '' no es una fecha, y el índice único de correos admite un solo '' por club.
  if (safeUpdate.birth_date === '') safeUpdate.birth_date = null
  if (safeUpdate.email === '') safeUpdate.email = null

  // Estado anterior, para saber si esta edición suspende, reactiva o da de baja al alumno, y si le cambia el correo.
  const { data: before } = await supabase
    .from('athletes')
    .select('status, email, user_id')
    .eq('id', id)
    .eq('club_id', clubId)
    .maybeSingle()
  const previousStatus = (before?.status as string | null) ?? null

  const { technical_meta: sheet, ...columns } = safeUpdate
  if (before?.user_id && columns.email !== undefined && !sameEmail(before.email, columns.email)) {
    // La ficha es de quien entra con ese correo: con uno nuevo, la cuenta anterior deja de verla. La de quien administra
    // y además entrena depende de su rol, no del correo.
    const { data: owner } = await supabase
      .from('user_clubs')
      .select('role')
      .eq('user_id', before.user_id)
      .eq('club_id', clubId)
      .eq('is_active', true)
      .maybeSingle()
    if (owner?.role !== 'admin_athlete') columns.user_id = null
  }
  try {
    if (sheet) {
      const sport = await getClubSportType()
      const saved = await changeAthleteMeta(id, ({ technical_meta }) =>
        ({ meta: sheetFromForm(technical_meta, sheet as Record<string, unknown>, sport), columns }))
      if (saved.error) return saved
    } else {
      const { error } = await supabase.from('athletes').update(columns).eq('id', id).eq('club_id', clubId).select('id').single()
      if (error) throw new Error(error.message)
    }
  } catch (err) {
    const repeated = repeatedField((err as Error).message)
    if (repeated) return { error: repeated }
    throw err
  }

  if (typeof safeUpdate.status === 'string' && previousStatus && previousStatus !== safeUpdate.status) {
    await applyMembershipStatusChange(supabase, clubId, [id], safeUpdate.status)
  }

  revalidatePath('/dashboard/athletes')
  revalidatePath(`/dashboard/athletes/${id}`)
  return {}
}

/** Quita al alumno del club sin borrar nada: queda con `archived_at` y `restoreAthlete` lo recupera. */
export async function archiveAthlete(id: string) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: archived, error } = await supabase
    .from('athletes')
    .update({
      archived_at: new Date().toISOString(),
      status: 'inactive',
    })
    .eq('id', id)
    .eq('club_id', clubId)
    .is('archived_at', null)
    .select('id')

  if (error) throw new Error(error.message)

  // Cancelar la suscripción para que el cron de facturación no siga emitiendo cuotas ni
  // acumulando mora sobre un alumno que ya salió del club.
  await endPlans(supabase, clubId, id)

  // Aviso al alumno solo si esta llamada fue la que lo dio de baja (evita correos repetidos
  // si el alumno ya estaba archivado).
  if (archived && archived.length > 0) await notifyMembershipChange(id, 'cancelled')

  revalidatePath('/dashboard/athletes')
  revalidatePath(`/dashboard/athletes/${id}`)
  revalidatePath('/dashboard/payments')
  revalidatePath('/dashboard/finances')
}

/**
 * Recupera a quien se dio de baja, con todo su historial. Vuelve sin plan: el suyo terminó con la baja, y el tiempo que
 * no estuvo no se cobra. No se le escribe, porque el correo de reactivación dice que su plan sigue.
 */
export async function restoreAthlete(id: string): Promise<{ error?: string }> {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { name, email, user_id: userId, archived_at: archivedAt, clubRole } = await getAthleteById(id)
  if (!archivedAt) return {}
  if (isStaffOnly(clubRole)) return { error: `${name} ahora es del equipo. Si vuelve a entrenar, cámbiale el rol en Equipo.` }

  // Vigente puede haber una sola ficha por correo (`idx_athletes_unique_email`), y la lista muestra una sola por cuenta.
  const filters = [...(email ? [emailFilter(email)] : []), ...(userId ? [`user_id.eq.${userId}`] : [])]
  if (filters.length > 0) {
    const { data, error } = await supabase
      .from('athletes')
      .select('name, email, user_id')
      .eq('club_id', clubId)
      .is('archived_at', null)
      .or(filters.join(','))
    if (error) throw new Error(error.message)
    const hasEmail = (row: { email: string | null }) => !!email && sameEmail(row.email, email)
    const other = data.find((row) => hasEmail(row) || (userId && row.user_id === userId))
    if (other) {
      return {
        error: `${hasEmail(other) ? 'Ese correo' : 'Esa cuenta'} ya está en la ficha de ${other.name}. Dala de baja o cámbiale el correo, y vuelve a intentarlo.`,
      }
    }
  }

  // Antes de que vuelva: con la ficha vigente, un plan sin terminar emitiría cuotas.
  await endPlans(supabase, clubId, id)

  const { error } = await supabase
    .from('athletes')
    .update({ archived_at: null, status: 'active', enrollment_status: 'approved' })
    .eq('id', id)
    .eq('club_id', clubId)
  if (error) {
    const repeated = repeatedField(error.message)
    if (repeated) return { error: repeated }
    throw new Error(error.message)
  }

  revalidatePath('/dashboard/athletes')
  revalidatePath(`/dashboard/athletes/${id}`)
  revalidatePath('/dashboard/attendance')
  revalidatePath('/dashboard/payments')
  revalidatePath('/dashboard/finances')
  return {}
}

/** @deprecated Usa archiveAthlete: conserva pagos y reportes. */
export async function deleteAthlete(id: string) {
  await assertClubStaff()
  return archiveAthlete(id)
}

export async function bulkUpdateAthleteStatus(ids: string[], status: 'active' | 'inactive' | 'suspended') {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('athletes')
    .update({ status })
    .in('id', ids)
    .eq('club_id', clubId)
    .is('archived_at', null)
    .neq('status', status) // solo los que realmente cambian: evita avisos repetidos
    .select('id')

  if (error) throw new Error(error.message)

  await applyMembershipStatusChange(
    supabase,
    clubId,
    (data ?? []).map((row) => row.id as string),
    status,
  )

  revalidatePath('/dashboard/athletes')
  revalidatePath('/dashboard/subscriptions')
  return { updated: data?.length ?? 0 }
}

/**
 * Envía un correo de invitación a cualquier email para que la persona
 * se inscriba en el club. El link apunta a /[slug]/signup.
 */
export async function sendClubInvitationEmail(
  email: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertClubStaff()
    const z_email = email.toLowerCase().trim()
    if (!z_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(z_email)) {
      return { ok: false, error: 'Email inválido.' }
    }

    const clubInfo = await getClubInfo()
    const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://apexleap.vercel.app'
    const signupUrl = `${APP_URL}/${clubInfo.slug}/signup`

    if (!process.env.RESEND_API_KEY) {
      return { ok: false, error: 'RESEND_API_KEY no configurada en el servidor.' }
    }

    const { Resend } = await import('resend')
    const { normalizeClubPrimary, primaryForegroundForHex } = await import('@/lib/club-branding')
    const resend = new Resend(process.env.RESEND_API_KEY)

    const brandBg = normalizeClubPrimary(clubInfo.primary_color)
    const brandFg = primaryForegroundForHex(brandBg)
    const logoHtml = clubInfo.logo_url
      ? `<img src="${clubInfo.logo_url}" alt="${clubInfo.name}" style="max-height:48px;max-width:160px;margin-bottom:12px;display:block;margin-left:auto;margin-right:auto;" />`
      : ''

    const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>Te invitamos a ${clubInfo.name}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
  <tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
      <tr>
        <td style="background:${brandBg};padding:28px 40px;text-align:center;">
          ${logoHtml}
          <p style="margin:0;color:${brandFg};font-size:20px;font-weight:700;">${clubInfo.name}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:40px;">
          <h1 style="margin:0 0 16px;font-size:24px;color:#18181b;">¡Estás invitado/a!</h1>
          <p style="margin:0 0 16px;font-size:16px;color:#52525b;line-height:1.6;">
            Te han invitado a unirte a <strong>${clubInfo.name}</strong>. Haz clic en el botón
            para completar tu inscripción y empezar a entrenar.
          </p>
          <p style="margin:0 0 32px;font-size:16px;color:#52525b;line-height:1.6;">
            El proceso toma menos de 2 minutos. Solo necesitas crear una cuenta gratuita.
          </p>
          <table cellpadding="0" cellspacing="0">
            <tr>
              <td style="background:${brandBg};border-radius:8px;text-align:center;">
                <a href="${signupUrl}" style="display:inline-block;padding:14px 32px;color:${brandFg};font-size:16px;font-weight:700;text-decoration:none;">
                  Inscribirme ahora →
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:32px 0 0;font-size:13px;color:#a1a1aa;">
            Si el botón no funciona, copia este link:<br/>
            <a href="${signupUrl}" style="color:${brandBg};">${signupUrl}</a>
          </p>
        </td>
      </tr>
      <tr>
        <td style="background:#f4f4f5;padding:20px 40px;border-top:1px solid #e4e4e7;">
          <p style="margin:0;font-size:12px;color:#a1a1aa;text-align:center;">
            Enviado por <strong>${clubInfo.name}</strong> · ApexLeap
          </p>
        </td>
      </tr>
    </table>
  </td></tr>
</table>
</body></html>`

    const replyTo = clubInfo.email?.trim() || process.env.RESEND_REPLY_TO?.trim() || undefined

    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? 'ApexLeap <onboarding@resend.dev>',
      to: z_email,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `Te invitan a unirte a ${clubInfo.name}`,
      html,
    })

    if (error) return { ok: false, error: error.message }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error inesperado.' }
  }
}

/**
 * Envía (o reenvía) el correo de invitación/bienvenida a un alumno existente.
 * Útil cuando el alumno aún no ha creado su cuenta o quiere recibir el link de nuevo.
 */
export async function sendAthleteInvitation(
  athleteId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertClubStaff()
    const clubId = await getClubId()
    const supabase = createAdminClient()

    // Obtener datos del alumno
    const { data: athlete, error: athleteErr } = await supabase
      .from('athletes')
      .select('id, name, email')
      .eq('id', athleteId)
      .eq('club_id', clubId)
      .single()

    if (athleteErr || !athlete) return { ok: false, error: 'Alumno no encontrado.' }
    if (!athlete.email) return { ok: false, error: 'El alumno no tiene email registrado.' }

    const clubInfo = await getClubInfo()

    // Reenvío manual: se envía siempre (acción explícita del admin), pero con el texto
    // de la plantilla de bienvenida del club.
    const welcomeTpl = getAutoTemplate(clubInfo.settings, 'welcome')
    const vars = { nombre: athlete.name, club: clubInfo.name }
    const btnUrl = renderTemplateVars(welcomeTpl.buttonUrl, vars).trim()
    const buttonOverride = btnUrl
      ? { text: renderTemplateVars(welcomeTpl.buttonText, vars).trim() || 'Ver más', url: btnUrl }
      : undefined

    const result = await sendInvitationEmail({
      to: athlete.email,
      athleteName: athlete.name,
      clubName: clubInfo.name,
      clubSlug: clubInfo.slug,
      logoUrl: clubInfo.logo_url,
      brandColor: clubInfo.primary_color,
      replyTo: clubInfo.email,
      subjectOverride: renderTemplateVars(welcomeTpl.subject, vars),
      introOverride: renderTemplateVars(welcomeTpl.body, vars),
      buttonOverride,
    })

    if (!result.success) return { ok: false, error: result.error ?? 'No se pudo enviar el correo.' }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error inesperado.' }
  }
}

/**
 * Fija el día de cobro (billing anchor) de la suscripción activa del alumno y realinea el ciclo:
 * el período actual (que contiene hoy, según el nuevo día) se considera cubierto y el próximo
 * cobro cae en el día elegido del período siguiente. No genera deuda retroactiva ni toca cuotas
 * vencidas existentes; solo reordena la facturación futura (y con ella los recordatorios).
 */
export async function setAthleteBillingDay(athleteId: string, day: number): Promise<void> {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const anchorDay = Math.max(1, Math.min(28, Math.round(day)))

  const { data: sub } = await supabase
    .from('subscriptions')
    .select('id, plans(billing_cycle)')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .eq('status', 'active')
    .maybeSingle()
  if (!sub) throw new Error('El alumno no tiene una suscripción activa a la cual fijarle el día de cobro.')

  const plansData = sub.plans as unknown
  const plan = Array.isArray(plansData) ? plansData[0] : (plansData as { billing_cycle: string } | null)
  const cycle = (plan?.billing_cycle ?? 'monthly') as BillingCycle

  const now = nowInTimeZone(await getClubTimeZone())
  const { periodStart, periodEnd } = calculatePeriodStartForPayment(anchorDay, now, cycle, null)
  const periodStartStr = ymdFromDate(periodStart)
  const periodEndStr = periodEnd ? ymdFromDate(periodEnd) : null

  // `next_billing_date` es el INICIO del próximo período, no el fin del actual: el cron lo usa
  // tal cual como `period_start` de la cuota que emite. Al guardar aquí el fin de período
  // (un día antes) el ciclo se corría un día hacia atrás cada vez que se editaba el día de cobro,
  // deshaciendo el ancla recién fijada.
  const nextStart = calculateNextPeriodStart(periodStart, cycle)
  const nextBillingStr = nextStart ? ymdFromDate(nextStart) : null

  const { error } = await supabase
    .from('subscriptions')
    .update({
      billing_anchor_day: anchorDay,
      current_period_start: periodStartStr,
      current_period_end: periodEndStr,
      end_date: periodEndStr,
      next_billing_date: nextBillingStr,
    })
    .eq('id', sub.id)
    .eq('club_id', clubId)
  if (error) throw new Error(error.message)

  revalidatePath(`/dashboard/athletes/${athleteId}`)
  revalidatePath('/dashboard/athletes')
  revalidatePath('/dashboard/payments')
}

/**
 * Avisa al alumno por correo de un cambio en su membresía: suspensión (pausa temporal), baja del
 * club o reactivación. Best-effort: cualquier fallo se loguea pero nunca revierte el cambio de estado,
 * y respeta la plantilla automática del club (si la desactivó, no se envía nada).
 */
async function notifyMembershipChange(athleteId: string, variant: 'suspended' | 'cancelled' | 'reactivated') {
  try {
    const clubId = await getClubId()
    const supabase = createAdminClient()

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

    const clubInfo = await getClubInfo()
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

type SupabaseAdmin = ReturnType<typeof createAdminClient>

/**
 * Termina el plan de quien se va, también si estaba en pausa. El último cuenta aunque haya vencido: cancelado, pagar
 * después lo que quedó debiendo no se lo devuelve (ver `activateSubscriptionForPaidPayment`).
 */
async function endPlans(supabase: SupabaseAdmin, clubId: string, athleteId: string) {
  const { data: plans, error } = await supabase
    .from('subscriptions')
    .select('id, status')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const open = plans.filter(({ status }, i) => status !== 'cancelled' && (status !== 'expired' || i === 0))
  if (open.length === 0) return
  const { error: failed } = await supabase
    .from('subscriptions')
    .update({ status: 'cancelled' })
    .eq('club_id', clubId)
    .in('id', open.map((plan) => plan.id))
  if (failed) throw new Error(failed.message)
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
async function applyMembershipStatusChange(
  supabase: SupabaseAdmin,
  clubId: string,
  athleteIds: string[],
  status: string,
) {
  if (athleteIds.length === 0) return

  if (status === 'suspended') {
    await pauseSubscriptions(supabase, clubId, athleteIds)
  } else if (status === 'active') {
    const timeZone = await getClubTimeZone()
    for (const athleteId of athleteIds) await resumePausedSubscription(supabase, clubId, athleteId, timeZone)
  } else if (status === 'inactive') {
    for (const athleteId of athleteIds) await cancelPriorSubscriptions(supabase, clubId, athleteId)
  } else {
    return
  }

  const variant = status === 'suspended' ? 'suspended' : status === 'active' ? 'reactivated' : 'cancelled'
  for (const athleteId of athleteIds) await notifyMembershipChange(athleteId, variant)
}

/**
 * Suspende temporalmente a un alumno (p. ej. lesión, pausa de entrenamiento): pasa a estado
 * 'suspended' y PAUSA su facturación (la suscripción activa pasa a 'paused', que el cron ignora).
 * No borra deuda existente; solo deja de generar cuotas nuevas mientras esté suspendido.
 */
export async function suspendAthlete(id: string): Promise<void> {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: suspended, error } = await supabase
    .from('athletes')
    .update({ status: 'suspended' })
    .eq('id', id)
    .eq('club_id', clubId)
    .neq('status', 'suspended')
    .select('id')
  if (error) throw new Error(error.message)

  if (suspended && suspended.length > 0) {
    await applyMembershipStatusChange(supabase, clubId, [id], 'suspended')
  } else {
    // Ya figuraba suspendido (p. ej. por una vía que antes no pausaba): asegurar la pausa igual.
    await pauseSubscriptions(supabase, clubId, [id])
  }

  revalidatePath(`/dashboard/athletes/${id}`)
  revalidatePath('/dashboard/athletes')
  revalidatePath('/dashboard/subscriptions')
}

/**
 * Reactiva a un alumno suspendido: vuelve a 'active' y reanuda su suscripción pausada,
 * realineando el ciclo desde el período actual (sin cobrar el tiempo que estuvo suspendido).
 */
export async function reactivateAthlete(id: string): Promise<void> {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data: reactivated, error } = await supabase
    .from('athletes')
    .update({ status: 'active' })
    .eq('id', id)
    .eq('club_id', clubId)
    .neq('status', 'active')
    .select('id')
  if (error) throw new Error(error.message)

  if (reactivated && reactivated.length > 0) {
    await applyMembershipStatusChange(supabase, clubId, [id], 'active')
  } else {
    // Ya figuraba activo pero con la suscripción aún pausada: reanudarla igual.
    await resumePausedSubscription(supabase, clubId, id, await getClubTimeZone())
  }

  revalidatePath(`/dashboard/athletes/${id}`)
  revalidatePath('/dashboard/athletes')
  revalidatePath('/dashboard/subscriptions')
}
