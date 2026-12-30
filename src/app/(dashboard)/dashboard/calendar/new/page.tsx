export const dynamic = "force-dynamic"

import { ScheduleForm } from "@/components/calendar/ScheduleForm"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"
import { requireClubStaffPage } from "@/lib/actions/club-context"
import { getVenues } from "@/lib/actions/venues"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"

export const metadata = { title: "Nueva clase" }

export default async function NewSchedulePage() {
  await requireClubStaffPage()
  const [venues, timeZone] = await Promise.all([getVenues().catch(() => []), getClubTimeZone()])

  return (
    <Page>
      <PageHeader back={{ href: "/dashboard/calendar", label: "Calendario" }} title="Nueva clase" />
      <ScheduleForm venues={venues.map(({ id, name, city }) => ({ id, name, city: city ?? null }))} today={todayYmd(timeZone)} />
    </Page>
  )
}
