import { notFound, redirect } from "next/navigation"
import { SignIn } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { AuthFallback } from "@/components/tenant/AuthFallback"
import { TenantAuthPage } from "@/components/tenant/TenantAuthPage"
import { getClubBySlug } from "@/lib/actions/onboarding"
import { withTenantEntryNext } from "@/lib/tenant-entry"

export const metadata = { title: "Iniciar sesión" }

interface PageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ next?: string | string[] }>
}

export default async function TenantSignInPage({ params, searchParams }: PageProps) {
  const { slug } = await params
  const { next } = await searchParams
  const club = await getClubBySlug(slug)
  if (!club) notFound()

  const join = withTenantEntryNext(`/api/join/${club.slug}`, next)
  const { userId } = await auth()
  if (userId) redirect(join)

  return (
    <TenantAuthPage club={club} title={club.name}>
      <SignIn
        routing="hash"
        fallback={<AuthFallback />}
        // Sin esto, «Crear cuenta» lleva a la página para registrar un club nuevo.
        signUpUrl={withTenantEntryNext(`/${club.slug}/signup`, next)}
        forceRedirectUrl={join}
        fallbackRedirectUrl={join}
        signUpForceRedirectUrl={join}
        signUpFallbackRedirectUrl={join}
      />
    </TenantAuthPage>
  )
}
