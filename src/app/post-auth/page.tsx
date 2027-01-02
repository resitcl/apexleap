import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getClubBySlug } from '@/lib/actions/onboarding'
import { getPostAuthRedirectPath } from '@/lib/auth/post-auth'
import { TENANT_ENTRY_SLUG_COOKIE } from '@/lib/constants'

export const dynamic = 'force-dynamic'

/**
 * Entrada de la app instalada y de quien acaba de iniciar sesión: decide a qué pantalla va y la abre.
 *
 * Lo resuelve el servidor. Antes esperaba a que el navegador bajara la app, cargara las cuentas y preguntara por el destino:
 * tres viajes mirando «Preparando tu panel» cada vez que se abría.
 */
export default async function PostAuthPage() {
  // Vino por el enlace de un club: `join` lo deja como el club abierto y borra esta cookie.
  const slug = (await cookies()).get(TENANT_ENTRY_SLUG_COOKIE)?.value?.trim().toLowerCase()
  const club = slug ? await getClubBySlug(slug) : null

  redirect(club ? `/api/join/${club.slug}` : await getPostAuthRedirectPath())
}
