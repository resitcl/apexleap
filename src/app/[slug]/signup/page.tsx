import { notFound, redirect } from "next/navigation"
import { SignUp } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { AuthFallback } from "@/components/tenant/AuthFallback"
import { TenantAuthPage } from "@/components/tenant/TenantAuthPage"
import { getClubBySlug } from "@/lib/actions/onboarding"

export const metadata = { title: "Inscripción" }

interface PageProps {
  params: Promise<{ slug: string }>
}

export default async function TenantSignUpPage({ params }: PageProps) {
  const { slug } = await params

  const club = await getClubBySlug(slug)
  if (!club) notFound()

  const join = `/api/join/${club.slug}`
  const { userId } = await auth()
  if (userId) redirect(join)

  return (
    <TenantAuthPage club={club} title={`Inscríbete en ${club.name}`}>
      <SignUp
        routing="hash"
        fallback={<AuthFallback />}
        signInUrl={`/${club.slug}/signin`}
        forceRedirectUrl={join}
        fallbackRedirectUrl={join}
        signInForceRedirectUrl={join}
        signInFallbackRedirectUrl={join}
      />
    </TenantAuthPage>
  )
}
