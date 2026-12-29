export const dynamic = 'force-dynamic'

import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { BjjFederationLogo } from '@/components/athlete/BjjFederationLogo'
import { NoProfile } from '@/components/athlete/NoProfile'
import { PageHeader } from '@/components/shell/PageHeader'
import { Button } from '@/components/ui/button'
import { EmptyState, Page, Panel, StatStrip } from '@/components/ui/page-kit'
import { getMySubscriptionStatus } from '@/lib/actions/athlete-enrollment'
import { getClubId } from '@/lib/actions/club-context'
import { checkUserHasClub } from '@/lib/actions/onboarding'
import { getClubSettings } from '@/lib/actions/settings'
import { formatDay } from '@/lib/format'
import { aggregateTournamentStats, formatTournamentPlacingLine } from '@/lib/martial-arts-tournament-results'
import { getMartialArtsFederationOptions, isMartialArtsAcademySport, parseTournamentHistory } from '@/lib/sport-fields'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata = { title: 'Torneos y logros' }

/** Los torneos se editan dentro de la ficha. */
const EDIT_HREF = '/dashboard/athlete/profile#torneos'

export default async function AthleteLogrosPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect('/onboarding')

  const subStatus = await getMySubscriptionStatus()
  if (!subStatus.hasAthleteProfile || !subStatus.athlete) return <NoProfile />

  const clubId = await getClubId()

  const [athleteRes, settings] = await Promise.all([
    createAdminClient()
      .from('athletes')
      .select('id, name, technical_meta')
      .eq('club_id', clubId)
      .eq('id', subStatus.athlete.id)
      .single(),
    getClubSettings().catch(() => null),
  ])

  if (!athleteRes.data) redirect('/dashboard/athlete')

  const sportType = (settings as { sport_type?: string | null } | null)?.sport_type ?? null
  if (!sportType || !isMartialArtsAcademySport(sportType)) {
    redirect('/dashboard/athlete')
  }

  const meta = (athleteRes.data as { technical_meta?: Record<string, unknown> | null }).technical_meta ?? {}
  const entries = parseTournamentHistory(meta)
  const stats = aggregateTournamentStats(entries)
  const sorted = [...entries].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))

  const federations = getMartialArtsFederationOptions(sportType)
  const federationName = (value: string) => federations.find((f) => f.value === value)?.label ?? value

  if (entries.length === 0) {
    return (
      <Page>
        <PageHeader />
        <EmptyState
          title="Todavía no hay torneos"
          description="Agrega los tuyos en tus datos, con sus resultados, o pide a tu club que los cargue."
          action={<Button asChild><Link href={EDIT_HREF}>Agregar un torneo</Link></Button>}
        />
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader actions={<Button asChild variant="outline"><Link href={EDIT_HREF}><Pencil />Editar torneos</Link></Button>} />

      <StatStrip
        stats={[
          { label: 'Torneos', value: stats.tournaments },
          { label: 'Oro', value: stats.gold },
          { label: 'Plata', value: stats.silver },
          { label: 'Bronce', value: stats.bronze },
        ]}
      />

      <Panel flush title="Historial">
        <ul>
          {sorted.map((e) => (
            <li key={e.id} className="flex items-start gap-4 border-t border-row px-4 py-3.5 md:px-5">
              <div className="min-w-0 flex-1 break-words">
                <h3 className="font-medium">{e.event_name || 'Torneo sin nombre'}</h3>
                <p className="text-muted-foreground">
                  {[e.federation && federationName(e.federation), e.date && formatDay(e.date, { day: 'numeric', month: 'long', year: 'numeric' })]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {!!e.results?.length && (
                  <ul className="mt-2 space-y-1">
                    {e.results.map((placing) => <li key={placing.id}>{formatTournamentPlacingLine(sportType, placing)}</li>)}
                  </ul>
                )}
                {e.achievements?.trim() && <p className="mt-2 whitespace-pre-line">{e.achievements.trim()}</p>}
                {e.notes?.trim() && <p className="mt-2 whitespace-pre-line text-muted-foreground">{e.notes.trim()}</p>}
              </div>
              <BjjFederationLogo federation={e.federation} />
            </li>
          ))}
        </ul>
      </Panel>
    </Page>
  )
}
