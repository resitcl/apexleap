import { cache } from 'react'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { CLUB_COOKIE } from '@/lib/constants'
import { ilikeExact } from '@/lib/email-match'
import { getSportVocab, type SportVocab } from '@/lib/sport-vocab'


/**
 * Club activo del usuario. Envuelto en `cache()` de React: se resuelve UNA vez por request
 * aunque lo llamen decenas de veces (el layout, la página y cada server action lo invocan).
 * Antes cada llamada repetía la lectura de cookies + la consulta a `user_clubs`, y eso se
 * acumulaba en el TTFB hasta dejar la pantalla en negro en el arranque de la PWA.
 */
export const getClubId = cache(async function getClubId(): Promise<string> {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const supabase = createAdminClient()

  try {
    const cookieStore = await cookies()
    const preferred = cookieStore.get(CLUB_COOKIE)?.value
    if (preferred) {
      const { data } = await supabase
        .from('user_clubs')
        .select('club_id')
        .eq('user_id', userId)
        .eq('club_id', preferred)
        .eq('is_active', true)
        .maybeSingle()
      if (data) return data.club_id as string
    }
  } catch {
    // cookies() not available in this context — fall through to DB
  }

  const { data, error } = await supabase
    .from('user_clubs')
    .select('club_id')
    .eq('user_id', userId)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (error || !data) throw new Error('Club no encontrado')
  return data.club_id as string
})

/** Rol en `user_clubs` (incluye admin que también entrena como jugador). */
export type UserRole = 'admin' | 'admin_athlete' | 'coach' | 'athlete'

/**
 * Rol tal como está en `user_clubs.role` (incluye admin_athlete).
 * Cacheado por request: lo consultan el layout y cada guard de permisos.
 */
export const getClubMembershipRole = cache(async function getClubMembershipRole(): Promise<string> {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const supabase = createAdminClient()
  const clubId = await getClubId()

  const { data } = await supabase
    .from('user_clubs')
    .select('role')
    .eq('user_id', userId)
    .eq('club_id', clubId)
    .eq('is_active', true)
    .single()

  return (data?.role as string) ?? 'athlete'
})

export async function getUserRole(): Promise<UserRole> {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const supabase = createAdminClient()
  const clubId = await getClubId()

  const { data } = await supabase
    .from('user_clubs')
    .select('role')
    .eq('user_id', userId)
    .eq('club_id', clubId)
    .eq('is_active', true)
    .single()

  const raw = (data?.role as string) ?? 'athlete'
  if (raw === 'admin' || raw === 'admin_athlete' || raw === 'coach' || raw === 'athlete') {
    return raw
  }
  return 'athlete'
}

/** Rol de staff que puede usar el asistente IA del club (no atletas). */
export async function canAccessClubAiChat(): Promise<boolean> {
  const role = await getClubMembershipRole()
  return role === 'admin' || role === 'admin_athlete' || role === 'coach'
}

/** Redirige al portal del atleta si el rol en `user_clubs` es solo `athlete` (sin staff). */
export async function requireClubStaffPage() {
  const role = await getClubMembershipRole()
  if (role === 'athlete') redirect('/dashboard/athlete')
}

/**
 * Throw si el usuario actual no es staff del club (admin, admin_athlete o coach).
 * Pensado para server actions. No redirige; lanza para que el caller maneje el error.
 */
export async function assertClubStaff(): Promise<void> {
  const role = await getClubMembershipRole()
  if (role !== 'admin' && role !== 'admin_athlete' && role !== 'coach') {
    throw new Error('No tienes permisos para realizar esta acción')
  }
}

export function isClubStaffRole(role: string): boolean {
  return role === 'admin' || role === 'admin_athlete' || role === 'coach'
}

/**
 * Throw si el usuario actual no es administrador del club (admin o admin_athlete).
 * Más restrictivo que `assertClubStaff` — excluye a `coach`. Pensado para acciones
 * financieras, de configuración del club, de equipo y de gobernanza (reglas).
 */
export async function assertClubAdmin(): Promise<void> {
  const role = await getClubMembershipRole()
  if (role !== 'admin' && role !== 'admin_athlete') {
    throw new Error('Solo administradores pueden realizar esta acción')
  }
}

export function isClubAdminRole(role: string): boolean {
  return role === 'admin' || role === 'admin_athlete'
}

/**
 * Guard de PÁGINA para secciones solo-admin que NO son delegables a coaches (p. ej. Comunicaciones,
 * cuyas acciones exigen admin/admin_athlete). Mismo criterio que `assertClubAdmin`, pero redirigiendo:
 * el atleta vuelve a su portal y el coach al dashboard.
 *
 * Llamar al inicio de la página y FUERA de try/catch (`redirect` lanza).
 */
export async function requireClubAdminPage(): Promise<void> {
  const role = await getClubMembershipRole()
  if (role === 'athlete') redirect('/dashboard/athlete')
  if (role === 'admin' || role === 'admin_athlete') return
  redirect('/dashboard')
}

/** Capacidades que el admin del club puede delegar a los coaches. */
export type CoachCapability = 'finances' | 'rules' | 'club_config' | 'team'

export const COACH_CAPABILITIES: CoachCapability[] = ['finances', 'rules', 'club_config', 'team']

export type CoachPermissions = Record<CoachCapability, boolean>

/** Lee los permisos de coach del club actual (clubs.settings.coach_permissions). Default: todo en false. */
export async function getCoachPermissions(): Promise<CoachPermissions> {
  const clubId = await getClubId()
  const supabase = createAdminClient()
  const { data } = await supabase.from('clubs').select('settings').eq('id', clubId).single()
  const settings = (data?.settings ?? {}) as Record<string, unknown>
  const raw = (settings.coach_permissions ?? {}) as Record<string, unknown>
  const out = {} as CoachPermissions
  for (const cap of COACH_CAPABILITIES) out[cap] = raw[cap] === true
  return out
}

/**
 * Autoriza una acción que por defecto es solo-admin pero que el admin del club puede
 * delegar a coaches por capacidad. Admin/admin_athlete siempre pasan; coach pasa solo
 * si el club habilitó esa capacidad en `clubs.settings.coach_permissions`.
 */
export async function assertClubCapability(cap: CoachCapability): Promise<void> {
  if (!(await hasClubCapability(cap))) throw new Error('No tienes permisos para realizar esta acción')
}

/** Mismo criterio que `assertClubCapability`, sin lanzar: para mostrar u ocultar acciones en la UI. */
export async function hasClubCapability(cap: CoachCapability): Promise<boolean> {
  const role = await getClubMembershipRole()
  if (role === 'admin' || role === 'admin_athlete') return true
  if (role === 'coach') return (await getCoachPermissions())[cap]
  return false
}

/**
 * Guard de PÁGINA para secciones que el admin puede delegar por capacidad (Pagos, Suscripciones,
 * Planes, Adm. Financiera…). Mismo criterio que `assertClubCapability`, pero redirigiendo:
 * el atleta vuelve a su portal y el coach sin la capacidad vuelve al dashboard.
 *
 * Ocultar el ítem del menú no protege nada: sin este guard cualquier miembro del club podía abrir
 * la URL directamente. Llamar al inicio de la página y FUERA de try/catch (`redirect` lanza).
 */
export async function requireClubCapabilityPage(cap: CoachCapability): Promise<void> {
  const role = await getClubMembershipRole()
  if (role === 'athlete') redirect('/dashboard/athlete')
  if (role === 'admin' || role === 'admin_athlete') return
  if (role === 'coach') {
    const perms = await getCoachPermissions()
    if (perms[cap]) return
  }
  redirect('/dashboard')
}

/** La cuenta con que se entró, tal como está en Clerk. */
const getSessionAccount = cache(async function getSessionAccount() {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')
  const user = await (await clerkClient()).users.getUser(userId)
  const main = user.primaryEmailAddress ?? user.emailAddresses[0]

  return {
    userId,
    email: main?.emailAddress.trim().toLowerCase() || null,
    verifiedEmails: user.emailAddresses
      .filter((e) => e.verification?.status === 'verified')
      .map((e) => e.emailAddress.trim().toLowerCase()),
    fullName: [user.firstName, user.lastName].filter(Boolean).join(' '),
    photoUrl: user.imageUrl ?? null,
  }
})

/** Si no se pudo averiguar, cuenta como vigente: mejor no mostrar una ficha que mostrar la de otra persona. */
async function isDeletedAccount(clerkUserId: string): Promise<boolean> {
  try {
    await (await clerkClient()).users.getUser(clerkUserId)
    return false
  } catch (err) {
    return (err as { status?: number }).status === 404
  }
}

const LIVE_PLAN = ['active', 'paused', 'pending_payment']

/**
 * Quien tiene la sesión abierta: su cuenta, el club y su ficha (`athleteId` es `null` si no tiene). Es la única forma
 * de buscarla: así todas las pantallas encuentran la misma.
 *
 * La ficha se reconoce por la cuenta o por uno de sus correos. Cuando calza por un correo verificado queda unida a la
 * cuenta: la persona puede cambiar de correo sin perder de vista sus cuotas, y nadie más la ve aunque después use ese
 * correo.
 *
 * @param inClub solo donde el club no es el de la sesión, como el código QR de una sede.
 */
export const getCurrentPerson = cache(async function getCurrentPerson(inClub?: string) {
  const [clubId, { verifiedEmails, ...account }] = await Promise.all([inClub ?? getClubId(), getSessionAccount()])
  const { userId, email } = account
  const emails = [...new Set([email, ...verifiedEmails])].filter((address) => address !== null)

  const { data, error } = await createAdminClient()
    .from('athletes')
    .select('id, user_id, email, subscriptions(status)')
    .eq('club_id', clubId)
    .is('archived_at', null)
    .or([
      `user_id.eq.${userId}`,
      ...emails.map((address) => `email.ilike."${ilikeExact(address).replace(/[\\"]/g, '\\$&')}"`),
    ].join(','))
    .order('created_at')
  if (error) throw new Error(error.message)
  // La base lee un `*` como comodín, aunque vaya entre comillas: el correo tiene que calzar entero.
  const matches = data.filter((row) => row.user_id === userId || emails.includes(row.email?.toLowerCase()))
  // La que quedó unida a una cuenta que ya no existe vuelve a ser de quien tenga su correo.
  const isMine = await Promise.all(matches.map((row) => !row.user_id || row.user_id === userId || isDeletedAccount(row.user_id)))
  const rows = matches.filter((_, i) => isMine[i])

  // Calza más de una si cambió de correo y se inscribió de nuevo: manda la que tiene un plan, que es donde están sus cuotas.
  const rank = (row: (typeof rows)[number]) =>
    (row.subscriptions.some((s) => LIVE_PLAN.includes(s.status)) ? 4 : 0)
    + (row.user_id === userId ? 2 : 0)
    + (row.email?.toLowerCase() === email ? 1 : 0)
  const [mine] = rows.sort((a, b) => rank(b) - rank(a))

  const isLinked = rows.some((row) => row.user_id === userId)
  if (mine && !isLinked && verifiedEmails.includes(mine.email.toLowerCase())) await linkAthlete(mine, userId, clubId)
  return { ...account, clubId, athleteId: (mine?.id ?? null) as string | null }
})

/** Une la ficha a la cuenta, salvo las del equipo: una ficha unida a quien ya no entrena se archiva. */
async function linkAthlete(athlete: { id: string; user_id: string | null }, userId: string, clubId: string) {
  const supabase = createAdminClient()
  const { data: member } = await supabase
    .from('user_clubs')
    .select('role')
    .eq('user_id', userId)
    .eq('club_id', clubId)
    .eq('is_active', true)
    .maybeSingle()
  if (member?.role !== 'athlete' && member?.role !== 'admin_athlete') return

  const link = supabase.from('athletes').update({ user_id: userId }).eq('id', athlete.id).eq('club_id', clubId)
  // Solo si nadie más la unió entretanto.
  const { error } = await (athlete.user_id ? link.eq('user_id', athlete.user_id) : link.is('user_id', null))
  // Ya se sabe cuál es su ficha: si no se pudo unir ahora, se intenta en la próxima visita.
  if (error) console.error('[ficha] no se pudo unir a la cuenta:', error.message)
}

/** La ficha de quien tiene la sesión abierta. No lanza si no hay sesión o no tiene ficha. */
export async function resolveCurrentAthleteIdInClub(): Promise<string | null> {
  const { userId } = await auth()
  return userId ? (await getCurrentPerson()).athleteId : null
}

/** El equipo sin ficha propia no debe ver «Mi portal»: no hay nada que mostrarle. */
export const hasOwnAthleteProfile = async () => !!(await resolveCurrentAthleteIdInClub())

/** Nombre y correo de la cuenta, desde la copia local de Clerk: evita otra llamada a su API. */
export const getAccountIdentity = cache(async function getAccountIdentity(): Promise<{ name: string | null; email: string | null }> {
  const { userId } = await auth()
  if (!userId) return { name: null, email: null }
  const { data } = await createAdminClient().from('users').select('name, email').eq('clerk_id', userId).maybeSingle()
  return { name: (data?.name as string | null) ?? null, email: (data?.email as string | null) ?? null }
})

export async function getClubSportType(): Promise<string | null> {
  const clubId = await getClubId()
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('clubs')
    .select('sport_type')
    .eq('id', clubId)
    .single()
  return data?.sport_type ?? null
}

/**
 * Vocabulario del club activo según su deporte (p. ej. "Jugadores" vs
 * "Alumnos"). Úsalo en las páginas para que los labels visibles coincidan con
 * el menú lateral. Ante error devuelve el vocabulario por defecto.
 */
export async function getClubVocab(): Promise<SportVocab> {
  try {
    return getSportVocab(await getClubSportType())
  } catch {
    return getSportVocab(null)
  }
}

export async function getClubInfo(): Promise<{
  id: string
  name: string
  slug: string
  logo_url: string | null
  primary_color: string | null
  /** Email de contacto del club — se usa como reply-to en correos salientes */
  email: string | null
  /** settings JSON del club (payment_settings, auto_templates, etc.) */
  settings: Record<string, unknown>
}> {
  const clubId = await getClubId()
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('clubs')
    .select('id, name, slug, logo_url, primary_color, email, settings')
    .eq('id', clubId)
    .single()
  return {
    id: clubId,
    name: data?.name ?? 'Club',
    slug: data?.slug ?? 'club',
    logo_url: (data?.logo_url as string | null) ?? null,
    primary_color: (data?.primary_color as string | null) ?? null,
    email: (data?.email as string | null) ?? null,
    settings: (data?.settings as Record<string, unknown> | null) ?? {},
  }
}

export async function switchToClub(clubId: string): Promise<void> {
  const { userId } = await auth()
  if (!userId) throw new Error('No autorizado')

  const supabase = createAdminClient()
  const { data } = await supabase
    .from('user_clubs')
    .select('club_id')
    .eq('user_id', userId)
    .eq('club_id', clubId)
    .eq('is_active', true)
    .maybeSingle()

  if (!data) throw new Error('No tienes acceso a este club')

  const cookieStore = await cookies()
  cookieStore.set(CLUB_COOKIE, clubId, { path: '/', maxAge: 60 * 60 * 24 * 30, sameSite: 'lax' })
}
