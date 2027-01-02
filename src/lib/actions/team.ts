'use server'

import { auth } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { getClubId, assertClubCapability, isClubAdminRole } from '@/lib/actions/club-context'
import { sendTeamInvitationEmail } from '@/lib/email'
import { syncAthleteWithRole, type StaffRecords } from '@/lib/admin-athlete-sync'
import { getUsersInfo } from '@/lib/user-directory'

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Error desconocido')

const NEEDS_ADMIN = 'La academia no puede quedarse sin administrador. Antes, dale ese rol a otra persona.'

/** Si es la única persona que administra la academia. */
async function isOnlyAdmin(clubId: string, accountId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('user_clubs')
    .select('user_id')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .in('role', ['admin', 'admin_athlete'])
  if (error) throw new Error(error.message)
  return data.length === 1 && data[0].user_id === accountId
}

export async function inviteUserToClub(
  email: string,
  role: 'admin' | 'admin_athlete' | 'coach' | 'athlete'
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertClubCapability('team')
    const { userId } = await auth()
    if (!userId) return { ok: false, error: 'No autorizado' }

    const clubId = await getClubId()
    const supabase = createAdminClient()

    const address = email.toLowerCase().trim()

    const [{ data: club }, { data: existing }] = await Promise.all([
      supabase.from('clubs').select('name, slug, logo_url, primary_color').eq('id', clubId).single(),
      supabase.from('club_invitations').select('id, status').eq('club_id', clubId).eq('email', address).maybeSingle(),
    ])
    if (!club) return { ok: false, error: 'Club no encontrado' }
    if (existing?.status === 'pending')
      return { ok: false, error: 'Ya existe una invitación pendiente para ese email.' }

    const { data: invitation, error: dbErr } = await supabase
      .from('club_invitations')
      .upsert({
        club_id: clubId, email: address, role, invited_by: userId,
        status: 'pending', accepted_at: null,
      }, { onConflict: 'club_id,email' })
      .select('id')
      .single()
    if (dbErr) return { ok: false, error: `Error al guardar invitación: ${dbErr.message}` }

    const sent = await sendTeamInvitationEmail({
      to: address, clubName: club.name, clubSlug: club.slug, logoUrl: club.logo_url, brandColor: club.primary_color,
    })
    if (!sent.success) {
      console.error('[equipo] no salió la invitación:', sent.error)
      await supabase.from('club_invitations').update({ status: 'revoked' }).eq('id', invitation.id)
      return { ok: false, error: 'No se pudo enviar el correo. Revisa la dirección e inténtalo de nuevo.' }
    }

    revalidatePath('/dashboard/settings/team')
    return { ok: true }
  } catch (err: unknown) {
    return { ok: false, error: errorText(err) }
  }
}

export async function revokeInvitation(invitationId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertClubCapability('team')
    const { userId } = await auth()
    if (!userId) return { ok: false, error: 'No autorizado' }

    const clubId = await getClubId()
    const supabase = createAdminClient()

    const { data: inv } = await supabase
      .from('club_invitations').select('id')
      .eq('id', invitationId).eq('club_id', clubId).maybeSingle()
    if (!inv) return { ok: false, error: 'Invitación no encontrada' }

    await supabase.from('club_invitations').update({ status: 'revoked' }).eq('id', invitationId)
    revalidatePath('/dashboard/settings/team')
    return { ok: true }
  } catch (err: unknown) {
    return { ok: false, error: errorText(err) }
  }
}

export async function removeTeamMember(accountId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertClubCapability('team')
    const { userId } = await auth()
    if (!userId) return { ok: false, error: 'No autorizado' }
    if (userId === accountId) return { ok: false, error: 'No puedes removerte a ti mismo' }

    const clubId = await getClubId()
    const supabase = createAdminClient()
    if (await isOnlyAdmin(clubId, accountId)) return { ok: false, error: NEEDS_ADMIN }

    const { error } = await supabase
      .from('user_clubs').update({ is_active: false })
      .eq('user_id', accountId).eq('club_id', clubId)
    if (error) return { ok: false, error: error.message }

    revalidatePath('/dashboard/settings/team')
    return { ok: true }
  } catch (err: unknown) {
    return { ok: false, error: errorText(err) }
  }
}

export async function updateTeamMemberRole(
  accountId: string,
  role: 'admin' | 'admin_athlete' | 'coach' | 'athlete'
): Promise<{ ok: true; records: StaffRecords } | { ok: false; error: string }> {
  try {
    const { userId } = await auth()
    if (!userId) return { ok: false, error: 'No autorizado' }

    const clubId = await getClubId()
    const supabase = createAdminClient()

    const { data: members } = await supabase
      .from('user_clubs')
      .select('user_id, role')
      .in('user_id', [userId, accountId])
      .eq('club_id', clubId)
      .eq('is_active', true)
    const roleOf = (id: string): string => members?.find((m) => m.user_id === id)?.role ?? ''

    // Solo admin/admin_athlete pueden cambiar roles.
    if (!isClubAdminRole(roleOf(userId))) {
      return { ok: false, error: 'No tienes permisos para cambiar roles.' }
    }
    if (!isClubAdminRole(role) && await isOnlyAdmin(clubId, accountId)) return { ok: false, error: NEEDS_ADMIN }

    const { error } = await supabase
      .from('user_clubs')
      .update({ role })
      .eq('user_id', accountId)
      .eq('club_id', clubId)
      .eq('is_active', true)

    if (error) return { ok: false, error: error.message }

    const records = await syncAthleteWithRole({ clubId, userId: accountId, previousRole: roleOf(accountId), role })
      .catch((err): StaffRecords => {
        console.error('[updateTeamMemberRole] no se pudo poner al día la ficha:', err)
        return { archived: [], kept: [] }
      })

    revalidatePath('/dashboard/settings/team')
    revalidatePath('/dashboard/athletes')
    revalidatePath('/dashboard/attendance')
    return { ok: true, records }
  } catch (err: unknown) {
    return { ok: false, error: errorText(err) }
  }
}

export async function getTeamData() {
  await assertClubCapability('team')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const [membersRes, invitationsRes, clubRes] = await Promise.all([
    supabase
      .from('user_clubs')
      .select('user_id, role, is_active, created_at')
      .eq('club_id', clubId)
      .eq('is_active', true)
      .order('created_at'),
    supabase
      .from('club_invitations')
      .select('id, email, role, status, created_at, accepted_at')
      .eq('club_id', clubId)
      .order('created_at', { ascending: false }),
    supabase
      .from('clubs')
      .select('slug')
      .eq('id', clubId)
      .single(),
  ])

  const members = membersRes.data ?? []
  const info = await getUsersInfo(members.map((m) => m.user_id))

  return {
    members: members.map((m) => ({ ...m, ...info[m.user_id] })),
    invitations: invitationsRes.data ?? [],
    clubSlug: clubRes.data?.slug ?? '',
  }
}
