import { notFound, redirect } from "next/navigation"
import { SignUp } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { AuthFallback } from "@/components/tenant/AuthFallback"
import { TenantAuthPage } from "@/components/tenant/TenantAuthPage"
import { getClubBySlug } from "@/lib/actions/onboarding"
import { withTenantEntryNext } from "@/lib/tenant-entry"

export const metadata = { title: "Inscripción" }

interface PageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ next?: string | string[] }>
}

export default async function TenantSignUpPage({ params, searchParams }: PageProps) {
  const { slug } = await params
  const { next } = await searchParams
  const club = await getClubBySlug(slug)
  if (!club) notFound()

  const join = withTenantEntryNext(`/api/join/${club.slug}`, next)
  const { userId } = await auth()
  if (userId) redirect(join)

  return (
    <TenantAuthPage club={club} title={`Inscríbete en ${club.name}`}>
      <SignUp
        routing="hash"
        fallback={<AuthFallback />}
        signInUrl={withTenantEntryNext(`/${club.slug}/signin`, next)}
        forceRedirectUrl={join}
        fallbackRedirectUrl={join}
        signInForceRedirectUrl={join}
        signInFallbackRedirectUrl={join}
      />
    </TenantAuthPage>
  )
}
