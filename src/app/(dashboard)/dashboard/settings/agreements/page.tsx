export const dynamic = "force-dynamic"

import { getAgreementTemplates } from "@/lib/actions/agreements"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { formatInClubZone } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Callout, EmptyState, Page, RowList, rowClass } from "@/components/ui/page-kit"
import { EditAgreementButton, NewAgreementButton } from "@/components/agreements/AgreementForm"

export const metadata = { title: "Acuerdos" }

export default async function AgreementsSettingsPage() {
  await requireClubStaffPage()
  let agreements: Awaited<ReturnType<typeof getAgreementTemplates>> = []
  let failed = false

  const [vocab, timeZone] = await Promise.all([getClubVocab(), getClubTimeZone()])
  try {
    agreements = await getAgreementTemplates(false) // También los inactivos
  } catch {
    failed = true
  }

  return (
    <Page>
      <PageHeader actions={agreements.length > 0 && <NewAgreementButton />} />

      {failed ? (
        <Callout tone="danger">No se pudieron cargar los acuerdos. Actualiza la página para intentarlo de nuevo.</Callout>
      ) : agreements.length === 0 ? (
        <EmptyState
          title="Aún no hay acuerdos"
          description={`Escribe el reglamento, los términos o una autorización. Cada ${vocab.athlete.toLowerCase()} lo lee y lo acepta con un clic antes de usar la app.`}
          action={<NewAgreementButton />}
        />
      ) : (
        <RowList>
          {agreements.map((agreement) => (
            <li key={agreement.id} className={rowClass}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 className="min-w-0 font-medium break-words">{agreement.name}</h2>
                  {!agreement.is_active
                    ? <Badge variant="secondary">Inactivo</Badge>
                    : agreement.is_required_for_enrollment && <Badge variant="outline">Obligatorio</Badge>}
                </div>
                {agreement.description && <p className="text-muted-foreground">{agreement.description}</p>}
                <p className="text-muted-foreground">
                  {[
                    `Versión ${agreement.version}`,
                    !agreement.valid_months ? 'no vence' : agreement.valid_months === 1 ? 'vence al mes' : `vence a los ${agreement.valid_months} meses`,
                    `creado el ${formatInClubZone(agreement.created_at, { day: 'numeric', month: 'short', year: 'numeric' }, timeZone)}`,
                  ].join(' · ')}
                </p>
              </div>
              <EditAgreementButton agreement={agreement} />
            </li>
          ))}
        </RowList>
      )}
    </Page>
  )
}
