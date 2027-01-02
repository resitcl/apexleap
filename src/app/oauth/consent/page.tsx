import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { ClubMark } from "@/components/shell/ClubMark"
import { Button } from "@/components/ui/button"
import { decideConnection } from "@/lib/actions/connection"
import { getSession, sessionClient } from "@/lib/auth"
import { isTrustedRedirect } from "@/lib/mcp/auth"

export const metadata = { title: "Conectar con Claude" }
export const dynamic = "force-dynamic"

/** Aquí manda Supabase a quien está conectando Claude con su cuenta, para que diga si lo permite. */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string | string[] }> }) {
  const { authorization_id: id } = await searchParams
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) return <Expired />

  const session = await getSession()
  if (!session) redirect(`/sign-in?${new URLSearchParams({ to: `/oauth/consent?authorization_id=${id}` })}`)

  const { data, error } = await (await sessionClient()).auth.oauth.getAuthorizationDetails(id)
  if (error || !data) return <Expired />
  // Ya lo había permitido.
  if (!("authorization_id" in data)) {
    if (isTrustedRedirect(data.redirect_url)) redirect(data.redirect_url)
    return <Untrusted />
  }
  if (!isTrustedRedirect(data.redirect_uri)) return <Untrusted />

  const { host, hostname } = new URL(data.redirect_uri)
  return (
    <Sheet title="¿Conectar Claude con ApexLeap?">
      <p className="text-muted-foreground">
        Claude podrá ver a los alumnos y sus cobros, y registrar pagos o contenido, en las academias que administras. Siempre te
        muestra un resumen antes de guardar.
      </p>
      <dl className="mt-5 grid gap-3">
        <div><dt className="text-muted-foreground">Tu cuenta</dt><dd className="font-medium break-words">{session.email}</dd></div>
        <div>
          <dt className="text-muted-foreground">Se conecta a</dt>
          <dd className="font-medium break-words">{hostname === "localhost" || hostname === "127.0.0.1" ? "Un programa en este computador" : host}</dd>
        </div>
      </dl>
      <form action={decideConnection} className="mt-6 grid gap-2">
        <input type="hidden" name="authorization_id" value={id} />
        <Button type="submit" name="decision" value="approve" className="h-11">Conectar</Button>
        <Button type="submit" name="decision" value="deny" variant="ghost" className="h-11">No conectar</Button>
      </form>
      <p className="mt-4 text-muted-foreground">Si no fuiste tú quien empezó esto en Claude, no lo conectes.</p>
    </Sheet>
  )
}

const Expired = () => (
  <Sheet title="Esta solicitud ya no sirve">
    <p className="text-muted-foreground">Vuelve a Claude y conecta ApexLeap de nuevo.</p>
  </Sheet>
)

const Untrusted = () => (
  <Sheet title="No podemos hacer esta conexión">
    <p className="text-muted-foreground">Quien la pide no es Claude. No compartimos nada con ese sitio.</p>
  </Sheet>
)

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 py-10 text-sm">
      <ClubMark name="ApexLeap" logoUrl={null} />
      <section className="sheet w-full max-w-md px-6 py-7 sm:px-8">
        <h1 className="text-lg font-semibold">{title}</h1>
        <div className="mt-2">{children}</div>
      </section>
    </main>
  )
}
