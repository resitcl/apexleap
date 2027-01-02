import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth/AuthForm"
import { auth } from "@/lib/auth"
import { googleHref } from "@/lib/auth/google"
import { getPostAuthRedirectPath } from "@/lib/auth/post-auth"

export const metadata = { title: "Crear cuenta" }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const { userId } = await auth()
  if (userId) redirect(await getPostAuthRedirectPath())

  return (
    <>
      <p className="max-w-sm text-center text-sm text-muted-foreground">
        Esta cuenta es para registrar una academia. Si vienes a inscribirte en una, usa el enlace que te envió.
      </p>
      <AuthForm
        mode="signup"
        to="/post-auth"
        google={googleHref("/post-auth", "/sign-up")}
        googleFailed={(await searchParams).google === "error"}
        otherHref="/sign-in"
      />
    </>
  )
}
