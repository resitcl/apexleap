import { notFound, redirect } from "next/navigation"
import { AuthForm } from "@/components/auth/AuthForm"
import { TenantAuthPage } from "@/components/tenant/TenantAuthPage"
import { getClubBySlug } from "@/lib/actions/onboarding"
import { auth } from "@/lib/auth"
import { googleHref } from "@/lib/auth/google"
import { withTenantEntryNext } from "@/lib/tenant-entry"

export const metadata = { title: "Inscripción" }

interface PageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ next?: string | string[]; google?: string }>
}

export default async function TenantSignUpPage({ params, searchParams }: PageProps) {
  const { slug } = await params
  const { next, google } = await searchParams
  const club = await getClubBySlug(slug)
  if (!club) notFound()

  const join = withTenantEntryNext(`/api/join/${club.slug}`, next)
  const { userId } = await auth()
  if (userId) redirect(join)

  return (
    <TenantAuthPage club={club} title={`Inscríbete en ${club.name}`}>
      <AuthForm
        mode="signup"
        to={join}
        google={googleHref(join, withTenantEntryNext(`/${club.slug}/signup`, next))}
        googleFailed={google === "error"}
        otherHref={withTenantEntryNext(`/${club.slug}/signin`, next)}
        slug={club.slug}
      />
    </TenantAuthPage>
  )
}
