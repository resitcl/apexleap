import { notFound } from 'next/navigation'
import {
  getPublicClubLanding,
  getPublicClubCoaches,
  getPublicClubAthletes,
  getPublicClubCategories,
  getPublicFeaturedMedia,
  getPublicRecentResults,
  getPublicUpcomingSchedule,
  getPublicClubStats,
} from '@/lib/actions/landing'
import { ClubLandingPage, type PublicClub } from '@/components/landing/ClubLandingPage'
import { todayYmd } from '@/lib/billing-utils'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const club = await getPublicClubLanding(slug)
  if (!club) return { title: 'Club no encontrado' }
  const c = club as Record<string, unknown>
  const logoUrl = typeof c.logo_url === 'string' ? c.logo_url : undefined
  return {
    title: { absolute: c.name as string },
    description: (c.landing_description ?? c.description ?? `Bienvenido a ${c.name}`) as string,
    manifest: `/club/${slug}/manifest`,
    appleWebApp: {
      capable: true,
      title: c.name as string,
      statusBarStyle: 'default',
    },
    ...(logoUrl
      ? {
          icons: {
            icon: [{ url: logoUrl }],
            apple: [{ url: logoUrl }],
          },
        }
      : {}),
    openGraph: {
      title: c.name as string,
      description: (c.landing_description ?? c.description ?? '') as string,
      images: logoUrl ? [logoUrl] : [],
    },
  }
}

export default async function ClubLandingRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const club = await getPublicClubLanding(slug) as unknown as PublicClub | null
  if (!club) notFound()

  const today = todayYmd(club.timezone)

  const [coaches, athletes, categories, media, results, schedule, stats] = await Promise.all([
    club.landing_show_team ? getPublicClubCoaches(club.id) : [],
    club.landing_show_athletes ? getPublicClubAthletes(club.id) : [],
    club.landing_show_about ? getPublicClubCategories(club.id) : [],
    club.landing_show_media ? getPublicFeaturedMedia(club.id) : [],
    club.landing_show_results ? getPublicRecentResults(club.id) : [],
    club.landing_show_schedule ? getPublicUpcomingSchedule(club.id, today) : [],
    club.landing_show_stats ? getPublicClubStats(club.id) : null,
  ])

  return <ClubLandingPage club={club} today={today} coaches={coaches} athletes={athletes} categories={categories} media={media} results={results} schedule={schedule} stats={stats} />
}
