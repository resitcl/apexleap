import Link from "next/link"
import { redirect } from "next/navigation"
import { CoachDay } from "@/components/coach/CoachDay"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { Callout, EmptyState, Page } from "@/components/ui/page-kit"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getCoachDashboard } from "@/lib/actions/dashboard"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { minutesSinceMidnightInTimeZone } from "@/lib/attendance/clubCheckIn"
import { getClubTimeZone } from "@/lib/club-timezone"
import { vocabTitle } from "@/lib/page-title"

export const generateMetadata = () => vocabTitle((v) => v.coach)

export const dynamic = "force-dynamic"

export default async function CoachPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")
  await requireClubStaffPage()

  const [data, vocab, timeZone] = await Promise.all([
    getCoachDashboard().catch(() => null),
    getClubVocab(),
    getClubTimeZone(),
  ])
  const people = vocab.athletes.toLowerCase()

  return (
    <Page>
      <PageHeader />
      {!data ? (
        <Callout tone="danger">No se pudo cargar el día de hoy. Recarga la página en unos minutos.</Callout>
      ) : data.athletes.length === 0 ? (
        <EmptyState
          title={`No hay ${people} activos`}
          description="Aquí tomas la asistencia de cada clase y ves quiénes pueden entrenar."
          action={<Button asChild><Link href="/dashboard/athletes">Ver {people}</Link></Button>}
        />
      ) : (
        <CoachDay
          people={data.athletes.map(({ id, name, photo_url, health_status, semaforo }) => ({ id, name, photo_url, health_status, semaforo }))}
          classes={data.sessions}
          attendance={data.attendanceToday.map(({ id, athlete_id, schedule_id, is_valid }) => ({ id, athlete_id, schedule_id, is_valid }))}
          nextClassId={data.nextSession?.id ?? null}
          minutesNow={minutesSinceMidnightInTimeZone(new Date(), timeZone)}
          peopleLabel={people}
        />
      )}
    </Page>
  )
}
