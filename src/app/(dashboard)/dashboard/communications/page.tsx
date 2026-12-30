export const dynamic = "force-dynamic"

import { MessageComposer } from "@/components/communications/MessageComposer"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, EmptyState, Page, Panel, rowClass } from "@/components/ui/page-kit"
import { getCategories } from "@/lib/actions/categories"
import { getClubVocab, requireClubAdminPage } from "@/lib/actions/club-context"
import { getCommunicationLogs, getCommunicationsAthletes, getMessageTemplates, type CommunicationLog } from "@/lib/actions/communications"
import { getPlans } from "@/lib/actions/plans"
import { formatInClubZone } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { plural } from "@/lib/format"
import { cn } from "@/lib/utils"

export const metadata = { title: "Mensajes" }

const SENT_TO: Record<string, string> = {
  individual: "A una persona",
  payment_request: "Cobro a una persona",
  all: "A todos",
  filter: "A un grupo",
  selection: "A personas elegidas",
}
const sentTo = (log: CommunicationLog) => SENT_TO[log.kind] ?? SENT_TO[log.audience_type ?? ""]

export default async function CommunicationsPage() {
  await requireClubAdminPage()
  const [athletes, templates, plansRaw, categoriesRaw, logs, vocab, timeZone] = await Promise.all([
    getCommunicationsAthletes().catch(() => null),
    getMessageTemplates().catch(() => []),
    getPlans().catch(() => [] as Array<{ id: string; name: string }>),
    getCategories().catch(() => [] as Array<{ id: string; name: string }>),
    getCommunicationLogs(30).catch(() => []),
    getClubVocab(),
    getClubTimeZone(),
  ])

  const plans = (plansRaw as Array<{ id: string; name: string }>).map((p) => ({ id: p.id, name: p.name }))
  const categories = (categoriesRaw as Array<{ id: string; name: string }>).map((c) => ({ id: c.id, name: c.name }))
  const people = vocab.athletes.toLowerCase()

  return (
    <Page>
      <PageHeader />

      {!athletes && <Callout tone="danger">No pudimos cargar a tus {people}. Recarga la página para intentarlo de nuevo.</Callout>}

      {athletes?.length === 0 && (
        <EmptyState title={`Todavía no hay ${people} a quienes escribir`} description="Cuando los agregues, podrás enviarles correos desde aquí." />
      )}

      {!!athletes?.length && (
        <MessageComposer
          athletes={athletes}
          templates={templates}
          plans={plans}
          categories={categories}
          person={vocab.athlete.toLowerCase()}
          people={people}
        />
      )}

      <Panel title="Mensajes enviados" flush>
        {logs.length === 0 ? (
          <p className="border-t border-row px-5 py-10 text-center text-muted-foreground">Todavía no has enviado mensajes.</p>
        ) : (
          <ul>
            {logs.map((log) => (
              <li key={log.id} className={cn(rowClass, "border-t")}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{log.subject || "Sin asunto"}</p>
                  <p className="text-muted-foreground">
                    {[
                      formatInClubZone(log.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, timeZone),
                      sentTo(log),
                    ].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p>{plural(log.sent_count, "enviado", "enviados")}</p>
                  {log.failed_count > 0 && <p className="text-danger">{plural(log.failed_count, "no salió", "no salieron")}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Page>
  )
}
