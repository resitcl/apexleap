import { SignUp } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { getPostAuthRedirectPath } from "@/lib/auth/post-auth"

export default async function SignUpPage() {
  const { userId } = await auth()

  if (userId) {
    redirect(await getPostAuthRedirectPath())
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4">
      <div className="max-w-md text-center text-sm">
        <p className="font-medium">Crea una cuenta para registrar tu club</p>
        <p className="text-muted-foreground">Si vienes a inscribirte en uno, entra con el enlace que te envió.</p>
      </div>
      <SignUp forceRedirectUrl="/post-auth" fallbackRedirectUrl="/post-auth" />
    </div>
  )
}
