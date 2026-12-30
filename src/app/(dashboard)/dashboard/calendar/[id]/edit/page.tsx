import { notFound } from "next/navigation"
import { ScheduleForm } from "@/components/calendar/ScheduleForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { getClubId, requireClubStaffPage } from "@/lib/actions/club-context"
import { getVenues } from "@/lib/actions/venues"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { createAdminClient } from "@/lib/supabase/admin"

export const metadata = { title: "Editar clase" }

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EditSchedulePage({ params }: PageProps) {
  await requireClubStaffPage()
  const { id } = await params

  const { data: schedule, error } = await createAdminClient()
    .from("schedules").select("*").eq("id", id).eq("club_id", await getClubId()).single()
  if (error || !schedule) notFound()

  const [venues, timeZone] = await Promise.all([getVenues().catch(() => []), getClubTimeZone()])

  return (
    <Page>
      <PageHeader
        back={{ href: `/dashboard/calendar/${id}`, label: schedule.name }}
        title="Editar clase"
      />
      <ScheduleForm
        scheduleId={id}
        venues={venues.map(({ id, name, city }) => ({ id, name, city: city ?? null }))}
        today={todayYmd(timeZone)}
        defaultValues={{
          name: schedule.name,
          description: schedule.description ?? "",
          // El domingo pudo quedar como 7 al importar: se guarda como 0.
          day_of_week: [...new Set(((schedule.day_of_week ?? []) as number[]).map((day) => day % 7))],
          start_time: schedule.start_time,
          end_time: schedule.end_time,
          start_date: schedule.start_date,
          end_date: schedule.end_date ?? "",
          capacity: schedule.capacity,
          venue_id: schedule.venue_id ?? "",
          access_rule: schedule.access_rule,
          is_active: schedule.is_active,
        }}
      />
    </Page>
  )
}
