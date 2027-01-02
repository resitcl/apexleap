export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { DateRow } from "@/components/athlete/DateRow"
import { NoProfile } from "@/components/athlete/NoProfile"
import { classNoun } from "@/components/athlete/agenda"
import { capitalize } from "@/components/calendar/format"
import { ScanButton } from "@/components/check-in/ScanButton"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { getMySubscriptionStatus } from "@/lib/actions/athlete-enrollment"
import { getClubId, getClubVocab } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { hasCheckInCode } from "@/lib/attendance/check-in"
import { calendarDateInTimeZone } from "@/lib/attendance/clubCheckIn"
import { addDaysYmd, formatInClubZone, nowInTimeZone, ymdFromDate } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { createAdminClient } from "@/lib/supabase/admin"

export const metadata = { title: "Asistencia" }

const RECENT = 30

export default async function AthleteAttendancePage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const subStatus = await getMySubscriptionStatus()
  if (!subStatus.hasAthleteProfile || !subStatus.athlete) return <NoProfile />

  const clubId = await getClubId()
  const [canScan, timeZone, vocab] = await Promise.all([hasCheckInCode(clubId).catch(() => false), getClubTimeZone(), getClubVocab()])
  const now = nowInTimeZone(timeZone)
  /** "YYYY-MM" del mes actual menos `offset` meses. */
  const monthKey = (offset: number) => ymdFromDate(new Date(now.getFullYear(), now.getMonth() - offset, 1)).slice(0, 7)

  const { data, error } = await createAdminClient()
    .from("attendance")
    .select("id, is_valid, checked_in_at, schedule_id, schedules(name)")
    .eq("club_id", clubId)
    .eq("athlete_id", subStatus.athlete.id)
    .order("checked_in_at", { ascending: false })
    .limit(200)
  // Sin la lista, las cifras dirían que no ha venido nunca: mejor la pantalla de error.
  if (error) throw new Error(error.message)

  type AttRow = { id: string; is_valid: boolean; checked_in_at: string; schedule_id: string | null; schedules: { name: string } | null }
  // El día sale del calendario del club: en UTC, una clase de las 21 h contaba como del día siguiente.
  const records = (data as unknown as AttRow[])
    .map((r) => ({ ...r, day: calendarDateInTimeZone(new Date(r.checked_in_at), timeZone) }))

  const validInMonth = (offset: number) => records.filter((r) => r.is_valid && r.day.startsWith(monthKey(offset))).length

  // Días seguidos con asistencia, contando desde hoy o desde ayer.
  const validDays = [...new Set(records.filter((r) => r.is_valid).map((r) => r.day))].sort().reverse()
  let streak = 0
  const today = ymdFromDate(now)
  if (validDays[0] === today || validDays[0] === addDaysYmd(today, -1)) {
    while (validDays[streak] === addDaysYmd(validDays[0], -streak)) streak++
  }

  const noun = classNoun(vocab.session).many

  return (
    <Page>
      <PageHeader />

      <StatStrip
        stats={[
          { label: `${capitalize(noun)} este mes`, value: validInMonth(0) },
          { label: "El mes pasado", value: validInMonth(1) },
          streak > 1 && { label: "Días seguidos", value: streak },
        ]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Cómo marcar tu asistencia" className="lg:order-last">
          <p className="text-muted-foreground">
            {canScan
              ? "Al llegar, escanea el código QR de la sede, desde aquí o con la cámara del celular. Tu asistencia se marca sola."
              : "Al llegar, apunta la cámara del celular al código QR de la sede y toca el enlace."}
          </p>
          {canScan && <ScanButton className="mt-4 w-full" />}
        </Panel>

        <Panel flush title="Últimas asistencias">
          {records.length === 0 ? (
            <p className="border-t border-row px-5 py-10 text-center text-muted-foreground md:px-6">
              Todavía no tienes asistencias. La primera aparecerá aquí apenas escanees el código.
            </p>
          ) : (
            <ul>
              {records.slice(0, RECENT).map((r) => (
                <DateRow
                  key={r.id}
                  date={r.day}
                  title={r.schedules?.name ?? "Asistencia"}
                  detail={!r.is_valid && <Badge variant="destructive" className="mt-1">No válida</Badge>}
                  aside={formatInClubZone(r.checked_in_at, { hour: "2-digit", minute: "2-digit" }, timeZone)}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Page>
  )
}
