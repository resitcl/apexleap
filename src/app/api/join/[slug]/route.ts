import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { acceptInvitation } from '@/lib/invitations'
import { CLUB_COOKIE, TENANT_ENTRY_SLUG_COOKIE } from '@/lib/constants'
import { tenantEntryDestination, withTenantEntryNext } from '@/lib/tenant-entry'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const next = request.nextUrl.searchParams.get('next')
  const session = await getSession()

  if (!session) {
    return NextResponse.redirect(new URL(withTenantEntryNext(`/${slug}/signin`, next), request.url))
  }

  const { userId } = session
  const supabase = createAdminClient()

  // Por aquí se abre la app instalada de cada club: todo lo que hay que saber se pide a la vez. El club, el rol de quien
  // entra si ya es parte de él, y la invitación al equipo que tenga pendiente.
  const { data: club } = await supabase
    .from('clubs')
    .select('id, slug, is_active, user_clubs(id, is_active, role), club_invitations(id, club_id, role)')
    .eq('slug', slug.trim().toLowerCase())
    .eq('user_clubs.user_id', userId)
    .eq('club_invitations.email', session.email ?? '')
    .eq('club_invitations.status', 'pending')
    .single()

  if (!club || !club.is_active) {
    const u = new URL('/sign-in', request.url)
    u.searchParams.set('club', 'invalido')
    return NextResponse.redirect(u)
  }

  // Check if user is already linked to this club
  const existing = club.user_clubs[0]
  const invitation = club.club_invitations[0]
  let role: string = existing?.role ?? 'athlete'

  if (invitation) {
    role = await acceptInvitation(session, invitation, existing?.is_active ? existing.role : null)
  } else if (existing) {
    // Reingreso por el enlace del club: siempre como alumno, igual que un alta nueva.
    // Los roles de staff los asigna un admin (Equipo) o el super admin.
    if (!existing.is_active) {
      await supabase
        .from('user_clubs')
        .update({ is_active: true, role: 'athlete' })
        .eq('id', existing.id)
        // Si un admin lo reactivó entre la lectura y este update, no pisar el rol que le dio.
        .eq('is_active', false)
      role = 'athlete'
    }
  } else {
    // Create new link as athlete
    await supabase
      .from('user_clubs')
      .insert({
        user_id: userId,
        club_id: club.id,
        role: 'athlete',
        is_active: true,
      })
  }

  // Determine role for redirect
  const destination =
    tenantEntryDestination(next) ?? (role === 'athlete' ? '/dashboard/athlete' : '/dashboard')

  // Set club cookie, clear tenant entry cookie, and redirect
  const response = NextResponse.redirect(new URL(destination, request.url))
  response.cookies.set(CLUB_COOKIE, club.id, {
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
    sameSite: 'lax',
  })
  response.cookies.set(TENANT_ENTRY_SLUG_COOKIE, '', { path: '/', maxAge: 0, sameSite: 'lax' })

  return response
}
