export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, EmptyState, Page, RowList } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { getPendingEnrollments } from "@/lib/actions/athlete-enrollment"
import { getUserRole } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getClubSettings } from "@/lib/actions/settings"
import { ageOn } from "@/lib/athlete-rules"
import { formatInClubZone, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { plural } from "@/lib/format"
import { getSportConfig, type SportField } from "@/lib/sport-fields"
import { EnrollmentReviewActions } from "./EnrollmentReviewActions"

export const metadata = { title: "Solicitudes" }

/** Lo que contestó en un campo propio del deporte, con el nombre de la opción y no su código. */
function answer(field: SportField, value: unknown): string {
  const label = (v: unknown) => field.options?.find((o) => o.value === v)?.label ?? String(v)
  return Array.isArray(value) ? value.map(label).join(", ") : label(value)
}

export default async function PendingEnrollmentsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const role = await getUserRole().catch(() => 'athlete' as const)
  if (role === 'athlete') redirect("/dashboard/athlete")

  let pending: Awaited<ReturnType<typeof getPendingEnrollments>> = []
  let failed = false
  try {
    pending = await getPendingEnrollments()
  } catch (e) {
    console.error("Error fetching pending enrollments:", e)
    failed = true
  }

  const [settings, timeZone] = await Promise.all([getClubSettings().catch(() => null), getClubTimeZone()])
  const sportFields = getSportConfig((settings as { sport_type?: string | null } | null)?.sport_type ?? null)?.fields ?? []
  const today = todayYmd(timeZone)

  return (
    <Page>
      <PageHeader />

      {failed && <Callout tone="danger">No pudimos cargar las solicitudes. Recarga la página para intentarlo de nuevo.</Callout>}

      {!failed && pending.length === 0 && (
        <EmptyState
          title="No hay solicitudes por revisar"
          description="Cuando alguien pida entrar al club, aparecerá aquí para que decidas."
        />
      )}

      {pending.length > 0 && (
        <RowList>
          {pending.map((person) => {
            const meta = (person.technical_meta ?? {}) as Record<string, unknown>
            const facts = [
              person.birth_date && plural(ageOn(person.birth_date, today), "año", "años"),
              ...sportFields.map((f) => meta[f.key] && `${f.label}: ${answer(f, meta[f.key])}`),
            ].filter(Boolean)

            return (
              <li key={person.id} className="flex flex-col gap-4 border-row px-4 py-4 not-first:border-t md:flex-row md:items-start md:gap-6 md:px-5">
                <div className="flex min-w-0 flex-1 gap-3">
                  <PersonAvatar name={person.name} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="font-medium">{person.name}</h2>
                    <p className="break-words text-muted-foreground">
                      {[person.email, person.phone].filter(Boolean).join(" · ") || "Sin correo ni teléfono"}
                    </p>
                    {facts.length > 0 && <p>{facts.join(" · ")}</p>}
                    {person.notes && <p className="whitespace-pre-line">«{person.notes}»</p>}
                    {person.enrollment_requested_at && (
                      <p className="text-xs text-subtle-foreground">
                        Pidió entrar el {formatInClubZone(person.enrollment_requested_at, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }, timeZone)}
                      </p>
                    )}
                  </div>
                </div>
                <EnrollmentReviewActions athleteId={person.id} name={person.name} hasEmail={!!person.email} />
              </li>
            )
          })}
        </RowList>
      )}
    </Page>
  )
}
