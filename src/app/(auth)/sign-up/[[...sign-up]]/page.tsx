import { SignUp } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { AuthFallback } from "@/components/tenant/AuthFallback"
import { getPostAuthRedirectPath } from "@/lib/auth/post-auth"

export const metadata = { title: "Crear cuenta" }

export default async function SignUpPage() {
  const { userId } = await auth()

  if (userId) {
    redirect(await getPostAuthRedirectPath())
  }

  return (
    <>
      <p className="max-w-sm text-center text-sm text-muted-foreground">
        Esta cuenta es para registrar una academia. Si vienes a inscribirte en una, usa el enlace que te envió.
      </p>
      <SignUp fallback={<AuthFallback />} forceRedirectUrl="/post-auth" fallbackRedirectUrl="/post-auth" />
    </>
  )
}
