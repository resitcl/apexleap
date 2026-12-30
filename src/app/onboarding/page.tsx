import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { OnboardingForm } from "@/components/onboarding/OnboardingForm"
import { getPostAuthRedirectPath } from "@/lib/auth/post-auth"
import { SignOutButton } from "@clerk/nextjs"
import Link from "next/link"
import { Callout } from "@/components/ui/page-kit"
import { TENANT_ENTRY_SLUG_COOKIE } from "@/lib/constants"

export const metadata = { title: "Crear academia" }

export default async function OnboardingPage() {
  const { userId } = await auth()
  if (!userId) redirect("/sign-in")

  // If user arrived via a club slug (e.g. /:slug/signup), redirect to join flow
  const cookieStore = await cookies()
  const tenantSlug = cookieStore.get(TENANT_ENTRY_SLUG_COOKIE)?.value?.trim().toLowerCase()
  if (tenantSlug) redirect(`/api/join/${tenantSlug}`)

  const hasClub = await checkUserHasClub()
  if (hasClub) redirect(await getPostAuthRedirectPath())

  const postAuthPath = await getPostAuthRedirectPath()
  if (postAuthPath === "/super-admin") redirect(postAuthPath)

  const quiet = "inline-flex min-h-11 items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-6 px-4 py-6 text-sm">
      <div className="flex items-center justify-between">
        <Link href="/" className={quiet}>Volver al inicio</Link>
        <SignOutButton redirectUrl="/">
          <button type="button" className={quiet}>Cerrar sesión</button>
        </SignOutButton>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.01em]">Crea tu academia</h1>
        <p className="mt-1 text-muted-foreground">Quedarás a cargo de su administración. Después puedes cambiar estos datos en Configuración.</p>
      </div>

      <OnboardingForm />

      <Callout tone="info">
        <p className="font-medium">¿Vienes a inscribirte o a hacer clases?</p>
        <p className="text-foreground">No crees una academia: entra con el enlace que te dio la tuya. Si no lo tienes, pídeselo a su administración.</p>
      </Callout>
    </main>
  )
}
