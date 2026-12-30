export const dynamic = 'force-dynamic'

import Link from 'next/link'
import { redirect } from 'next/navigation'
import { NoProfile } from '@/components/athlete/NoProfile'
import { PageHeader } from '@/components/shell/PageHeader'
import { AddTournamentButton } from '@/components/tournaments/TournamentDialogs'
import { TournamentRecord } from '@/components/tournaments/TournamentRecord'
import { Button } from '@/components/ui/button'
import { EmptyState, Page } from '@/components/ui/page-kit'
import { getClubSportType, getClubVocab } from '@/lib/actions/club-context'
import { checkUserHasClub } from '@/lib/actions/onboarding'
import { isBjj } from '@/lib/belt-progression'
import { todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { competitorDefaults } from '@/lib/martial-arts-tournament-results'
import { isMartialArtsAcademySport } from '@/lib/sport-fields'
import { competitionWords } from '@/lib/sport-vocab'
import { getMyEntries } from '@/lib/tournaments'

export async function generateMetadata() {
  return { title: isBjj(await getClubSportType()) ? 'Mis campeonatos' : 'Torneos y logros' }
}

export default async function AthleteLogrosPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect('/onboarding')

  const sportType = await getClubSportType()
  if (!sportType || !isMartialArtsAcademySport(sportType)) redirect('/dashboard/athlete')

  const [mine, vocab, timeZone] = await Promise.all([getMyEntries(), getClubVocab(), getClubTimeZone()])
  if (!mine) return <NoProfile />

  const today = todayYmd(timeZone)
  const words = competitionWords(vocab)
  const { entries } = mine
  const defaults = competitorDefaults(mine.meta, mine.birthDate, today)

  const add = <AddTournamentButton label={`Agregar ${words.one}`} sportType={sportType} defaults={defaults} />

  if (entries.length === 0) {
    return (
      <Page>
        <PageHeader />
        <EmptyState
          title={`Aún no tienes ${words.many}`}
          description={isBjj(sportType)
            ? 'Marca «Voy» en los que vienen, o agrega los que ya hiciste con sus resultados.'
            : 'Agrega los que ya hiciste, con sus resultados.'}
          action={<>{isBjj(sportType) && <Button asChild variant="outline"><Link href="/dashboard/athlete/tournaments">Ver los próximos</Link></Button>}{add}</>}
        />
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader actions={add} />
      <TournamentRecord entries={entries} sportType={sportType} today={today} label={vocab.competitions} aheadTitle="Donde vas" edit={{ defaults }} />
    </Page>
  )
}
