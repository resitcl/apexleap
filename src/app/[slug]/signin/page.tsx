import { notFound, redirect } from "next/navigation"
import { SignIn } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { AuthFallback } from "@/components/tenant/AuthFallback"
import { TenantAuthPage } from "@/components/tenant/TenantAuthPage"
import { getClubBySlug } from "@/lib/actions/onboarding"

export const metadata = { title: "Iniciar sesión" }

interface PageProps {
  params: Promise<{ slug: string }>
}

export default async function TenantSignInPage({ params }: PageProps) {
  const { slug } = await params

  const club = await getClubBySlug(slug)
  if (!club) notFound()

  const join = `/api/join/${club.slug}`
  const { userId } = await auth()
  if (userId) redirect(join)

  return (
    <TenantAuthPage club={club} title={club.name}>
      <SignIn
        routing="hash"
        fallback={<AuthFallback />}
        // Sin esto, «Crear cuenta» lleva a la página para registrar un club nuevo.
        signUpUrl={`/${club.slug}/signup`}
        forceRedirectUrl={join}
        fallbackRedirectUrl={join}
        signUpForceRedirectUrl={join}
        signUpFallbackRedirectUrl={join}
      />
    </TenantAuthPage>
  )
}
