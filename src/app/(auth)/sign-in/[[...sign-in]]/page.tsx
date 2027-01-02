import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth/AuthForm"
import { Callout } from "@/components/ui/page-kit"
import { auth } from "@/lib/auth"
import { googleHref } from "@/lib/auth/google"
import { getPostAuthRedirectPath } from "@/lib/auth/post-auth"
import { safePath } from "@/lib/auth/safe-path"

export const metadata = { title: "Iniciar sesión" }

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ club?: string; google?: string; to?: string }>
}) {
  const { club, google, to: wanted } = await searchParams
  // La solicitud de Claude para conectarse es lo único que espera a que la persona entre.
  const consent = safePath(wanted, "").startsWith("/oauth/consent?") ? safePath(wanted, "") : null
  const { userId } = await auth()

  if (userId) {
    const path = consent ?? await getPostAuthRedirectPath()
    if (path !== "/onboarding") redirect(path)
  }

  const to = consent ?? "/post-auth"
  const here = consent ? `/sign-in?${new URLSearchParams({ to: consent })}` : "/sign-in"
  return (
    <>
      {club === "invalido" && (
        <div role="alert" className="w-full max-w-md text-sm">
          <Callout>Ese enlace no existe. Revisa que esté bien escrito o pide el correcto a quien te lo envió.</Callout>
        </div>
      )}
      <AuthForm mode="signin" to={to} google={googleHref(to, here)} googleFailed={google === "error"} otherHref="/sign-up" />
    </>
  )
}
