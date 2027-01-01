import { createAdminClient } from '@/lib/supabase/admin'
import { clerkClient } from '@clerk/nextjs/server'
import { ageOn } from '@/lib/athlete-rules'
import { emailFilter, ilikeExact, sameEmail } from '@/lib/email-match'
import { plain } from '@/lib/search-text'
import { getUsersInfo } from '@/lib/user-directory'

/**
 * Asegura que exista una ficha activa en `athletes` para un usuario con rol
 * de jugador (p. ej. `admin_athlete`). Es idempotente.
 *
 * Si la ficha existía archivada (p. ej. el usuario fue `admin` y se archivó
 * la fila), la reactiva para que vuelva a la nómina y a la toma de asistencia.
 *
 * Se usa cuando:
 *  - Se acepta una invitación con rol `admin_athlete` (webhook de Clerk).
 *  - Se cambia el rol de un miembro existente a `admin_athlete` o `athlete`.
 */
export async function ensureAthleteRecordForUser(params: {
  clubId: string
  userId: string
  email: string | null
  name: string | null
}): Promise<string | null> {
  const { clubId, userId, email, name } = params

  if (!clubId || !userId) return null

  const supabase = createAdminClient()

  // Preferir ficha activa; si sólo existe una archivada (p. ej. pasó de admin a admin+atleta),
  // reactivarla para que vuelva a nómina y asistencia. Con varias, la última que se archivó.
  const { data: byUserRows } = await supabase
    .from('athletes')
    .select('id, archived_at')
    .eq('club_id', clubId)
    .eq('user_id', userId)
    .order('archived_at', { ascending: false, nullsFirst: true })
    .limit(1)
  const byUser = byUserRows?.[0] as { id: string; archived_at: string | null } | undefined
  if (byUser) {
    if (byUser.archived_at) {
      const { error: unarchErr } = await supabase
        .from('athletes')
        .update({
          archived_at: null,
          status: 'active',
          enrollment_status: 'approved',
          updated_at: new Date().toISOString(),
        })
        .eq('id', byUser.id)
      if (unarchErr) {
        console.error('[ensureAthleteRecordForUser] unarchive error:', unarchErr)
      }
    }
    return byUser.id as string
  }

  if (email) {
    // Preferir la ficha vigente: reactivar una archivada habiendo otra vigente con el mismo
    // email chocaría con idx_athletes_unique_email.
    const { data: byEmailRows } = await supabase
      .from('athletes')
      .select('id, user_id')
      .eq('club_id', clubId)
      .ilike('email', ilikeExact(email))
      .order('archived_at', { ascending: false, nullsFirst: true })
      .limit(1)
    const byEmail = byEmailRows?.[0]
    if (byEmail) {
      const prevUid = byEmail.user_id as string | null
      if (!prevUid || prevUid === userId) {
        await supabase
          .from('athletes')
          .update({
            user_id: userId,
            archived_at: null,
            status: 'active',
            enrollment_status: 'approved',
            updated_at: new Date().toISOString(),
          })
          .eq('id', byEmail.id as string)
      }
      return byEmail.id as string
    }
  }

  const finalName = (name && name.trim()) || email || 'Atleta'

  const { data: created, error } = await supabase
    .from('athletes')
    .insert({
      club_id: clubId,
      user_id: userId,
      name: finalName,
      email: email ?? null,
      status: 'active',
      health_status: 'healthy',
      enrollment_status: 'approved',
      technical_meta: {},
      performance_meta: {},
    })
    .select('id')
    .single()

  if (error) {
    console.error('[ensureAthleteRecordForUser] insert error:', error)
    return null
  }

  return (created?.id as string) ?? null
}

/** Los nombres de las fichas que se archivaron y de las que siguen activas porque son de otra persona. */
export type StaffRecords = { archived: string[]; kept: string[] }

const firstName = (name: string) => plain(name).trim().split(/\s+/)[0]

/**
 * ¿La ficha es de quien entra con esa cuenta? Muchos entran por su hijo: la ficha tiene su correo, pero es de un menor o
 * está a nombre de otra persona. Una cuenta sin nombre lleva el correo en su lugar: ahí no se puede comparar.
 */
function isOwnRecord(record: { name: string; birth_date: string | null }, accountName: string | null): boolean {
  if (record.birth_date && ageOn(record.birth_date, new Date().toISOString()) < 18) return false
  return !accountName || accountName.includes('@') || firstName(record.name) === firstName(accountName)
}

/** `isOwnRecord` para una ficha suelta. */
export async function isRecordOfAccount(record: { name: string; birth_date: string | null }, userId: string): Promise<boolean> {
  return isOwnRecord(record, (await getUsersInfo([userId]))[userId].name)
}

/**
 * Archiva la ficha de quien ahora es solo del equipo: deja de aparecer en la lista, la asistencia y las estadísticas, y
 * su plan termina al llegar el próximo cobro (ver `billing-cron`). Es la unida a su cuenta y, con `byEmail`, también la
 * que tiene su correo, que queda unida para recuperarla si vuelve a entrenar.
 *
 * La que es de otra persona, como su hijo, sigue activa y solo se separa de la cuenta.
 */
export async function archiveAthleteForUser({ clubId, userId, byEmail }: {
  clubId: string
  userId: string
  byEmail?: boolean
}): Promise<StaffRecords> {
  if (!clubId || !userId) return { archived: [], kept: [] }

  const supabase = createAdminClient()
  const account = (await getUsersInfo([userId]))[userId]
  const email = byEmail ? account.email : null
  const { data, error } = await supabase
    .from('athletes')
    .select('id, name, birth_date, user_id, email')
    .eq('club_id', clubId)
    .is('archived_at', null)
    .or([`user_id.eq.${userId}`, ...(email ? [emailFilter(email)] : [])].join(','))
  if (error) throw new Error(error.message)
  // La base lee un `*` como comodín: el correo tiene que calzar entero.
  const records = data.filter((row) => row.user_id === userId || sameEmail(row.email, email))
  const own = records.filter((row) => isOwnRecord(row, account.name))
  const others = records.filter((row) => !own.includes(row))

  const now = new Date().toISOString()
  const update = async (rows: { id: string }[], values: Record<string, string | null>) => {
    if (rows.length === 0) return
    const { error } = await supabase
      .from('athletes')
      .update({ ...values, updated_at: now })
      .eq('club_id', clubId)
      .in('id', rows.map((row) => row.id))
    if (error) throw new Error(error.message)
  }
  await Promise.all([
    update(own, { user_id: userId, archived_at: now, status: 'inactive' }),
    update(others.filter((row) => row.user_id === userId), { user_id: null }),
  ])
  return { archived: own.map((row) => row.name), kept: others.map((row) => row.name) }
}

const trains = (role: string | null | undefined) => role === 'athlete' || role === 'admin_athlete'

/**
 * Pone la ficha de alguien al día con su nuevo rol: quien entrena tiene una, y la de quien queda solo en el equipo se
 * archiva.
 */
export async function syncAthleteWithRole({ clubId, userId, previousRole, role }: {
  clubId: string
  userId: string
  previousRole: string | null | undefined
  role: string
}): Promise<StaffRecords> {
  if (trains(role)) {
    const { email, name } = (await getUsersInfo([userId]))[userId]
    await ensureAthleteRecordForUser({ clubId, userId, email, name })
    return { archived: [], kept: [] }
  }
  return archiveAthleteForUser({ clubId, userId, byEmail: trains(previousRole) })
}

/**
 * Archiva las fichas unidas a cuentas que son solo del equipo. Corrige datos anteriores a que el cambio de rol lo
 * hiciera: se llama al listar atletas. Devuelve cuántas archivó.
 */
export async function cleanupStaffOnlyAthletesForClub(clubId: string): Promise<number> {
  if (!clubId) return 0

  const supabase = createAdminClient()

  const { data: staffOnly } = await supabase
    .from('user_clubs')
    .select('user_id')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .in('role', ['admin', 'coach'])

  const userIds = (staffOnly ?? []).map((m) => m.user_id as string).filter(Boolean)
  if (userIds.length === 0) return 0

  const { data: records } = await supabase
    .from('athletes')
    .select('user_id')
    .eq('club_id', clubId)
    .in('user_id', userIds)
    .is('archived_at', null)

  const linked = new Set((records ?? []).map((row) => row.user_id as string))
  const done = await Promise.all([...linked].map((userId) => archiveAthleteForUser({ clubId, userId })))
  return done.reduce((sum, { archived }) => sum + archived.length, 0)
}

/**
 * Backfill: asegura una ficha `athletes` activa para cada miembro `admin_athlete`
 * del club (crear, fusionar por email o reactivar si estaba archivada).
 * Pensada para corregir datos preexistentes sin migración manual.
 */
export async function syncAdminAthletesForClub(clubId: string): Promise<number> {
  if (!clubId) return 0

  const supabase = createAdminClient()

  const { data: members } = await supabase
    .from('user_clubs')
    .select('user_id')
    .eq('club_id', clubId)
    .eq('role', 'admin_athlete')
    .eq('is_active', true)

  if (!members || members.length === 0) return 0

  const userIds = Array.from(
    new Set(members.map((m) => m.user_id as string).filter(Boolean))
  )
  if (userIds.length === 0) return 0

  const { data: linkedRows } = await supabase
    .from('athletes')
    .select('user_id')
    .eq('club_id', clubId)
    .in('user_id', userIds)
    .is('archived_at', null)

  const linkedUserIds = new Set(
    (linkedRows ?? []).map((a) => a.user_id as string).filter(Boolean)
  )

  const missing = userIds.filter((id) => !linkedUserIds.has(id))
  if (missing.length === 0) return 0

  const { data: usersRows } = await supabase
    .from('users')
    .select('clerk_id, email, name')
    .in('clerk_id', missing)

  const usersById: Record<string, { email: string | null; name: string | null }> = {}
  for (const row of usersRows ?? []) {
    usersById[row.clerk_id as string] = {
      email: (row.email as string | null) ?? null,
      name: (row.name as string | null) ?? null,
    }
  }

  const stillMissingClerkInfo = missing.filter((id) => !usersById[id])
  if (stillMissingClerkInfo.length > 0) {
    try {
      const clerk = await clerkClient()
      const clerkUsers = await clerk.users.getUserList({
        userId: stillMissingClerkInfo,
        limit: stillMissingClerkInfo.length,
      })
      for (const u of clerkUsers.data) {
        const userEmail = u.emailAddresses?.[0]?.emailAddress ?? null
        const userName =
          [u.firstName, u.lastName].filter(Boolean).join(' ') || userEmail
        usersById[u.id] = { email: userEmail, name: userName ?? null }
      }
    } catch (e) {
      console.error('[syncAdminAthletesForClub] clerk fetch failed:', e)
    }
  }

  let mergedOrCreated = 0

  for (const userId of missing) {
    const info = usersById[userId]
    const id = await ensureAthleteRecordForUser({
      clubId,
      userId,
      email: info?.email ?? null,
      name: info?.name ?? null,
    })
    if (id) mergedOrCreated++
  }

  return mergedOrCreated
}
