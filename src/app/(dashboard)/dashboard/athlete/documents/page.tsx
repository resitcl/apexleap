export const dynamic = "force-dynamic"

import type { ComponentProps } from "react"
import { redirect } from "next/navigation"
import { NoProfile } from "@/components/athlete/NoProfile"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { EmptyState, Page, RowList, rowClass } from "@/components/ui/page-kit"
import { getMySubscriptionStatus } from "@/lib/actions/athlete-enrollment"
import { getClubId } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { formatInClubZone, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay } from "@/lib/format"
import { createAdminClient } from "@/lib/supabase/admin"

export const metadata = { title: "Documentos" }

const STATUS: Record<string, { label: string; variant: ComponentProps<typeof Badge>["variant"] }> = {
  approved: { label: "Aprobado", variant: "success" },
  pending: { label: "En revisión", variant: "warning" },
  expired: { label: "Vencido", variant: "destructive" },
  rejected: { label: "Rechazado", variant: "destructive" },
}

const LONG_DATE = { day: "numeric", month: "long", year: "numeric" } as const

export default async function AthleteDocumentsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const subStatus = await getMySubscriptionStatus()
  if (!subStatus.hasAthleteProfile) return <NoProfile />

  const [clubId, timeZone] = await Promise.all([getClubId(), getClubTimeZone()])
  const { data: documents, error } = await createAdminClient()
    .from("documents")
    .select("id, name, status, expiry_date, created_at")
    .eq("club_id", clubId)
    .eq("athlete_id", subStatus.athlete!.id)
    .order("created_at", { ascending: false })
    .limit(50)
  if (error) throw new Error(error.message)

  const today = todayYmd(timeZone)

  return (
    <Page>
      <PageHeader />
      {documents.length === 0 ? (
        <EmptyState
          title="No tienes documentos"
          description="Cuando tu club cargue tu ficha médica, un contrato u otro documento tuyo, verás aquí en qué está y cuándo vence."
        />
      ) : (
        <RowList>
          {documents.map((doc) => {
            // El estado no cambia solo al pasar la fecha: un documento aprobado también vence.
            const overdue = !!doc.expiry_date && doc.expiry_date < today
            const status = (overdue ? STATUS.expired : STATUS[doc.status]) ?? STATUS.pending
            return (
              <li key={doc.id} className={rowClass}>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-medium break-words">{doc.name}</p>
                  <p className="text-muted-foreground">
                    {doc.expiry_date
                      ? `${overdue ? "Venció" : "Vence"} el ${formatDay(doc.expiry_date, LONG_DATE)}`
                      : `Subido el ${formatInClubZone(doc.created_at, LONG_DATE, timeZone)}`}
                  </p>
                </div>
                <Badge variant={status.variant}>{status.label}</Badge>
              </li>
            )
          })}
        </RowList>
      )}
    </Page>
  )
}
