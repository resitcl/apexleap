import { SignIn } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { Callout } from "@/components/ui/page-kit"
import { getPostAuthRedirectPath } from "@/lib/auth/post-auth"

export default async function SignInPage({
  searchParams,
}: {
  searchParams?: Promise<{ club?: string }>
}) {
  const { userId } = await auth()
  const sp = await searchParams
  const clubInvalido = sp?.club === "invalido"

  if (userId) {
    const path = await getPostAuthRedirectPath()
    if (path !== "/onboarding") {
      redirect(path)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 gap-4">
      {clubInvalido && (
        <div role="alert" className="w-full max-w-md text-sm">
          <Callout>No encontramos un club con ese enlace. Revisa que esté bien escrito o pídele a tu club el correcto.</Callout>
        </div>
      )}
      <SignIn forceRedirectUrl="/post-auth" fallbackRedirectUrl="/post-auth" />
    </div>
  )
}
