import { TacticalBoard, type Sport } from "@/components/coach/TacticalBoard"
import { getClubSportType, requireClubStaffPage } from "@/lib/actions/club-context"

export const metadata = { title: "Pizarra" }

function mapSportType(sportType: string | null): Sport {
  if (!sportType) return 'generic'
  const s = sportType.toLowerCase()
  if (s.includes('básquet') || s.includes('basket') || s.includes('baloncesto')) return 'basketball'
  if (s.includes('fútbol') || s.includes('futbol') || s.includes('soccer')) return 'soccer'
  if (s.includes('futsal') || s.includes('fútbol sala')) return 'futsal'
  if (s.includes('vóley') || s.includes('voley') || s.includes('volleyball')) return 'volleyball'
  if (s.includes('handball') || s.includes('balonmano')) return 'handball'
  return 'generic'
}

export default async function BoardPage() {
  await requireClubStaffPage()
  return <TacticalBoard sport={mapSportType(await getClubSportType())} />
}
