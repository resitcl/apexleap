'use server'

import { auth, clerkClient } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { ensureAthleteRecordForUser, archiveAthleteForUser } from '@/lib/admin-athlete-sync'
import { startOfDayInTimeZone } from '@/lib/billing-utils'
import { CLUB_COOKIE } from '@/lib/constants'
import { ilikeExact } from '@/lib/email-match'
import type { SaasPlan, SaasSubscription } from '@/lib/saas'
import { getUsersInfo } from '@/lib/user-directory'

const PLAN_COLUMNS = 'id, name, price_monthly, price_annual'

/** Supabase no conoce los tipos de estas tablas: la relación con el plan llega como objeto. */
const asSubscription = (row: unknown) => row as SaasSubscription

// ─── Acceso ────────────────────────────────────────────────────────────────
export async function requireSuperAdmin() {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('super_admins')
    .select('id')
    .eq('user_id', userId)
    .single()
  if (!data) throw new Error('Acceso denegado: no eres Super Admin')
  return userId
}

export async function isSuperAdmin(): Promise<boolean> {
  try {
    await requireSuperAdmin()
    return true
  } catch {
    return false
  }
}

// ─── Clubes ────────────────────────────────────────────────────────────────
/** Todos los clubes, con sus alumnos activos, sus cuentas y su plan de ApexLeap. Primero los activos. */
export async function getAllClubs() {
  await requireSuperAdmin()
  const supabase = createAdminClient()

  const [clubs, subs] = await Promise.all([
    supabase
      .from('clubs')
      .select('id, name, sport_type, city, primary_color, logo_url, is_active, created_at, athletes(count), user_clubs(count)')
      // Estos filtros son de lo que se cuenta, no de los clubes: uno sin alumnos también aparece.
      .eq('athletes.status', 'active')
      .is('athletes.archived_at', null)
      .eq('user_clubs.is_active', true)
      .order('is_active', { ascending: false })
      .order('name'),
    supabase
      .from('club_saas_subscriptions')
      .select(`club_id, status, billing_cycle, current_period_end, trial_ends_at, saas_plans(${PLAN_COLUMNS})`),
  ])
  if (clubs.error) throw new Error(clubs.error.message)
  if (subs.error) throw new Error(subs.error.message)

  const subByClub = new Map(subs.data.map((s) => [s.club_id as string, asSubscription(s)]))
  const count = (rows: unknown) => (rows as { count: number }[])[0]?.count ?? 0

  return clubs.data.map(({ athletes, user_clubs, ...club }) => ({
    ...club,
    athletes: count(athletes),
    accounts: count(user_clubs),
    sub: subByClub.get(club.id) ?? null,
  }))
}

/** Un club con lo que se ve en su ficha, o `null` si no existe. */
export async function getClubDetail(clubId: string) {
  await requireSuperAdmin()
  const supabase = createAdminClient()

  const { data: club } = await supabase
    .from('clubs')
    .select('id, name, slug, sport_type, description, city, country, phone, email, website, primary_color, logo_url, is_active, created_at, notes')
    .eq('id', clubId)
    .maybeSingle()
  if (!club) return null

  const people = () => supabase.from('athletes').select('id', { count: 'exact', head: true }).eq('club_id', clubId).is('archived_at', null)

  const [members, all, active, sub, history, paid] = await Promise.all([
    supabase.from('user_clubs').select('user_id, role').eq('club_id', clubId).eq('is_active', true).order('created_at'),
    people(),
    people().eq('status', 'active'),
    supabase
      .from('club_saas_subscriptions')
      .select(`status, billing_cycle, current_period_end, trial_ends_at, notes, saas_plans(${PLAN_COLUMNS})`)
      .eq('club_id', clubId)
      .maybeSingle(),
    supabase
      .from('saas_billing_history')
      .select('id, amount, status, billing_date')
      .eq('club_id', clubId)
      .order('billing_date', { ascending: false })
      .limit(12),
    fetchAllRows((from, to) =>
      supabase.from('payments').select('amount', { count: 'exact' }).eq('club_id', clubId).eq('status', 'paid').order('id').range(from, to),
    ),
  ])
  for (const result of [members, all, active, sub, history]) {
    if (result.error) throw new Error(result.error.message)
  }

  const info = await getUsersInfo((members.data ?? []).map((m) => m.user_id))

  return {
    club,
    members: (members.data ?? []).map((m) => ({ ...m, ...info[m.user_id] })),
    athletes: { all: all.count ?? 0, active: active.count ?? 0 },
    collected: paid.reduce((sum, p) => sum + Number(p.amount), 0),
    sub: sub.data ? { ...asSubscription(sub.data), notes: sub.data.notes as string | null } : null,
    history: history.data ?? [],
  }
}

/** Un club desactivado cierra su ingreso, su inscripción y su página web. Quien ya es parte de él sigue entrando. */
export async function setClubActive(clubId: string, isActive: boolean) {
  await requireSuperAdmin()
  const { error } = await createAdminClient()
    .from('clubs')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', clubId)
  if (error) throw new Error(error.message)
  revalidatePath('/super-admin', 'layout')
  return { ok: true }
}

/** Notas para quien opera ApexLeap: el club no las ve. */
export async function updateClubNotes(clubId: string, notes: string) {
  await requireSuperAdmin()
  const { error } = await createAdminClient()
    .from('clubs')
    .update({ notes: notes.trim() || null, updated_at: new Date().toISOString() })
    .eq('id', clubId)
  if (error) throw new Error(error.message)
  revalidatePath(`/super-admin/clubs/${clubId}`)
  return { ok: true }
}

// ─── Lo que cada club le paga a ApexLeap ───────────────────────────────────
export async function getSaasPlans(): Promise<SaasPlan[]> {
  await requireSuperAdmin()
  const { data, error } = await createAdminClient()
    .from('saas_plans')
    .select(PLAN_COLUMNS)
    .eq('is_active', true)
    .order('display_order')
  if (error) throw new Error(error.message)
  return data
}

/** Los últimos cobros a clubes, del más nuevo al más antiguo. */
export async function getSaasHistory() {
  await requireSuperAdmin()
  const { data, error } = await createAdminClient()
    .from('saas_billing_history')
    .select('id, amount, status, billing_date, clubs(name)')
    .order('billing_date', { ascending: false })
    .limit(50)
  if (error) throw new Error(error.message)
  return data.map(({ clubs, ...row }) => ({ ...row, clubName: (clubs as unknown as { name: string } | null)?.name ?? null }))
}

export async function updateClubSaasSub(clubId: string, input: {
  planId: string
  status: string
  cycle: string
  /** Último día de la prueba o del período pagado (AAAA-MM-DD), o vacío. */
  until: string
}) {
  await requireSuperAdmin()
  const until = input.until ? startOfDayInTimeZone(input.until).toISOString() : null

  const { error } = await createAdminClient()
    .from('club_saas_subscriptions')
    .upsert({
      club_id: clubId,
      saas_plan_id: input.planId,
      status: input.status,
      billing_cycle: input.cycle,
      // La prueba y el período pagado tienen cada uno su fecha: al pasar a pagar, la de la prueba queda.
      ...(input.status === 'trialing' ? { trial_ends_at: until } : { current_period_end: until }),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'club_id' })
  if (error) throw new Error(error.message)

  revalidatePath('/super-admin', 'layout')
  return { ok: true }
}

/** Registra a mano el pago de un club. */
export async function recordSaasBillingPayment(input: {
  club_id: string
  saas_plan_id: string
  amount: number
  status: 'paid' | 'pending' | 'failed'
  notes?: string
}) {
  await requireSuperAdmin()
  const { error } = await createAdminClient()
    .from('saas_billing_history')
    .insert({
      ...input,
      billing_date: new Date().toISOString(),
      paid_at: input.status === 'paid' ? new Date().toISOString() : null,
    })
  if (error) throw new Error(error.message)
  revalidatePath('/super-admin', 'layout')
  return { ok: true }
}

// ─── Cuentas de un club ────────────────────────────────────────────────────
type Role = 'admin' | 'coach' | 'athlete' | 'admin_athlete'

/**
 * Da acceso a un club a quien ya tiene cuenta en ApexLeap. Si nadie la tiene con ese correo no hace
 * nada y responde `found: false`: primero la persona tiene que crearla.
 */
export async function giveClubAccess(clubId: string, email: string, role: Role): Promise<{ found: boolean }> {
  await requireSuperAdmin()
  const supabase = createAdminClient()
  const address = email.trim().toLowerCase()
  if (!address) return { found: false }

  const { data: known } = await supabase.from('users').select('clerk_id').ilike('email', ilikeExact(address)).limit(1)
  let userId = known?.[0]?.clerk_id as string | undefined

  if (!userId) {
    const clerk = await clerkClient()
    const [account] = (await clerk.users.getUserList({ emailAddress: [address], limit: 1 })).data
    if (!account) return { found: false }
    // La cuenta existe en Clerk y todavía no en nuestra copia.
    const { error } = await supabase.from('users').upsert({
      clerk_id: account.id,
      email: address,
      name: [account.firstName, account.lastName].filter(Boolean).join(' ') || address,
      avatar_url: account.imageUrl ?? null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'clerk_id' })
    if (error) throw new Error(error.message)
    userId = account.id
  }

  await linkUserToClub(clubId, userId, role)
  return { found: true }
}

export async function linkUserToClub(clubId: string, clerkUserId: string, role: Role) {
  await requireSuperAdmin()
  const supabase = createAdminClient()

  const { data: existing } = await supabase
    .from('user_clubs')
    .select('id, is_active')
    .eq('user_id', clerkUserId)
    .eq('club_id', clubId)
    .single()

  if (existing) {
    const { error } = await supabase
      .from('user_clubs')
      .update({ is_active: true, role })
      .eq('id', existing.id)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await supabase
      .from('user_clubs')
      .insert({ user_id: clerkUserId, club_id: clubId, role, is_active: true })
    if (error) throw new Error(error.message)
  }

  if (role === 'admin_athlete' || role === 'athlete') {
    const { email, name } = (await getUsersInfo([clerkUserId]))[clerkUserId]
    await ensureAthleteRecordForUser({
      clubId,
      userId: clerkUserId,
      email,
      name,
    }).catch((err) => {
      console.error('[linkUserToClub] ensureAthleteRecordForUser:', err)
    })
  } else {
    // Rol staff sin jugador → archivar ficha de atleta si existía.
    await archiveAthleteForUser({ clubId, userId: clerkUserId }).catch((err) => {
      console.error('[linkUserToClub] archiveAthleteForUser:', err)
    })
  }

  revalidatePath('/super-admin', 'layout')
  return { ok: true }
}

export async function removeUserFromClub(clubId: string, clerkUserId: string) {
  await requireSuperAdmin()
  const supabase = createAdminClient()
  const { error } = await supabase
    .from('user_clubs')
    .update({ is_active: false })
    .eq('user_id', clerkUserId)
    .eq('club_id', clubId)
  if (error) throw new Error(error.message)
  revalidatePath('/super-admin', 'layout')
  return { ok: true }
}

/**
 * Activa la membresía del super admin al club y setea el cookie de club actual.
 * Si ya era miembro (p. ej. `admin_athlete`), **no modifica el rol** — antes un
 * upsert forzaba `admin` y borraba Admin+Atleta sin querer.
 */
export async function superAdminEnterClub(clubId: string) {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')
  await requireSuperAdmin()

  const supabase = createAdminClient()

  const { data: existing } = await supabase
    .from('user_clubs')
    .select('id')
    .eq('user_id', userId)
    .eq('club_id', clubId)
    .maybeSingle()

  if (existing) {
    const { error: upErr } = await supabase
      .from('user_clubs')
      .update({ is_active: true })
      .eq('id', existing.id)
    if (upErr) throw new Error(`No se pudo activar la membresía al club: ${upErr.message}`)
  } else {
    const { error: insErr } = await supabase.from('user_clubs').insert({
      user_id: userId,
      club_id: clubId,
      role: 'admin',
      is_active: true,
    })
    if (insErr) throw new Error(`No se pudo vincular al club: ${insErr.message}`)
  }

  const cookieStore = await cookies()
  cookieStore.set(CLUB_COOKIE, clubId, { path: '/', maxAge: 60 * 60 * 24 * 30, sameSite: 'lax' })

  revalidatePath('/dashboard')
  return { ok: true }
}
