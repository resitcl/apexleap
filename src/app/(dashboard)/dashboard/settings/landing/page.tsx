import { ExternalLink } from 'lucide-react'
import { getClubVocab, requireClubCapabilityPage } from '@/lib/actions/club-context'
import { getLandingSettings, type LandingInput } from '@/lib/actions/landing'
import { PageHeader } from '@/components/shell/PageHeader'
import { Button } from '@/components/ui/button'
import { Callout, Page } from '@/components/ui/page-kit'
import { LandingSettingsForm } from '@/components/settings/LandingSettingsForm'
import { SettingsColumn } from '@/components/settings/SettingsBlock'

export const metadata = { title: 'Página web' }

export default async function LandingSettingsPage() {
  await requireClubCapabilityPage('club_config')

  const [club, vocab] = await Promise.all([
    getLandingSettings()
      .then((data) => data as unknown as LandingInput & { name: string; slug: string })
      .catch(() => null),
    getClubVocab(),
  ])

  if (!club) {
    return (
      <Page>
        <PageHeader />
        <Callout tone="danger">No se pudo cargar la página web del club. Actualiza la página para intentarlo de nuevo.</Callout>
      </Page>
    )
  }

  const path = `/club/${club.slug}`
  return (
    <Page>
      <PageHeader
        actions={club.landing_enabled && (
          <Button asChild variant="outline">
            <a href={path} target="_blank" rel="noopener noreferrer"><ExternalLink />Ver página</a>
          </Button>
        )}
      />
      <SettingsColumn>
        <LandingSettingsForm path={path} clubName={club.name} initial={club} athletesLabel={vocab.athletes} isTeamSport={vocab.isTeamSport} />
      </SettingsColumn>
    </Page>
  )
}
