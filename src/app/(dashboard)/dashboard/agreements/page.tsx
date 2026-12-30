export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { getCurrentUserPendingAgreements } from "@/lib/actions/agreements"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Page, Panel } from "@/components/ui/page-kit"
import { AgreementAcceptForm } from "@/components/agreements/AgreementAcceptForm"

export const metadata = { title: "Documentos por aceptar" }

/**
 * Acuerdos que el alumno debe aceptar antes de usar la plataforma (términos y condiciones,
 * reglamento, autorizaciones). Cada uno se lee aquí mismo y se acepta con un clic.
 */
export default async function AgreementsPage() {
  const result = await getCurrentUserPendingAgreements({ withContent: true })

  // Nada pendiente: no hay nada que hacer en esta pantalla.
  if (!result.hasPending) {
    redirect("/dashboard")
  }

  const { agreements, athleteName } = result
  const firstName = athleteName?.trim().split(" ")[0]
  const single = agreements.length === 1

  return (
    <Page className="mx-auto w-full max-w-2xl">
      <PageHeader
        title={single ? "Un documento por aceptar" : `${agreements.length} documentos por aceptar`}
        description={`${firstName ? `Hola, ${firstName}. Antes` : "Antes"} de continuar, lee ${single ? "este documento" : "cada documento"} y acéptalo.`}
      />

      {agreements.map((agreement) => (
        <Panel
          key={agreement.templateId}
          title={agreement.templateName}
          aside={agreement.status === "expired" && <Badge variant="warning">Venció: acéptalo de nuevo</Badge>}
        >
          {agreement.templateDescription && <p className="mb-3 text-muted-foreground">{agreement.templateDescription}</p>}
          <AgreementAcceptForm
            templateId={agreement.templateId}
            version={agreement.version}
            content={agreement.content ?? ""}
          />
        </Panel>
      ))}

      <p className="text-xs text-muted-foreground">
        Al presionar «Acepto» queda registrada tu aceptación, con la fecha y la hora.
      </p>
    </Page>
  )
}
