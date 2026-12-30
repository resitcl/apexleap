export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMySubscriptionStatus } from "@/lib/actions/athlete-enrollment"
import { createAdminClient } from "@/lib/supabase/admin"
import { getClubId } from "@/lib/actions/club-context"
import { getClubSettings } from "@/lib/actions/settings"
import { getSportConfig } from "@/lib/sport-fields"
import { AthleteProfileForm } from "@/components/athlete/AthleteProfileForm"
import { NoProfile } from "@/components/athlete/NoProfile"
import { PageHeader } from "@/components/shell/PageHeader"
import { Page } from "@/components/ui/page-kit"

export const metadata = { title: "Perfil" }

export default async function AthleteProfilePage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const subStatus = await getMySubscriptionStatus()
  if (!subStatus.hasAthleteProfile || !subStatus.athlete) return <NoProfile />

  const clubId = await getClubId()
  const supabase = createAdminClient()

  const [athleteRes, settings] = await Promise.all([
    supabase
      .from("athletes")
      .select("id, name, phone, birth_date, emergency_contact, emergency_phone, technical_meta")
      .eq("club_id", clubId)
      .eq("id", subStatus.athlete.id)
      .single(),
    getClubSettings().catch(() => null),
  ])

  if (!athleteRes.data) redirect("/dashboard/athlete")

  const athlete = athleteRes.data as {
    id: string
    name: string
    phone: string | null
    birth_date: string | null
    emergency_contact: string | null
    emergency_phone: string | null
    technical_meta: Record<string, unknown> | null
  }

  const sportType = (settings as { sport_type?: string | null } | null)?.sport_type ?? null

  return (
    <Page>
      <PageHeader />
      <AthleteProfileForm athlete={athlete} sportConfig={getSportConfig(sportType)} sportType={sportType} />
    </Page>
  )
}
