import type { ReactNode } from 'react'
import Link from 'next/link'
import Script from 'next/script'
import { dateDetail, dayMonth, matchOutcome, matchScore } from '@/components/matches/match-info'
import { MediaTile } from '@/components/media/MediaTile'
import { ClubMark } from '@/components/shell/ClubMark'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel, StatStrip } from '@/components/ui/page-kit'
import { PersonAvatar } from '@/components/ui/person-avatar'
import { clubThemeCss } from '@/lib/club-branding'
import { sportIdentity } from '@/lib/sport-identity'
import { getSportVocab } from '@/lib/sport-vocab'
import { TrialForm } from './TrialForm'

export interface PublicClub {
  id: string
  name: string
  slug: string
  sport_type: string | null
  logo_url: string | null
  primary_color: string | null
  city: string | null
  country: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  description: string | null
  timezone: string | null
  landing_headline: string | null
  landing_description: string | null
  landing_cta_label: string | null
  landing_show_team: boolean
  landing_show_athletes: boolean
  landing_show_about: boolean
  landing_show_media: boolean
  landing_show_results: boolean
  landing_show_schedule: boolean
  landing_show_stats: boolean
  landing_trial_enabled: boolean
  landing_trial_description: string | null
  landing_trial_contact: string | null
  analytics_ga4_id: string | null
}

type PublicMatch = {
  id: string
  opponent: string | null
  match_date: string
  is_home: boolean
  location: string | null
  home_score?: number | null
  away_score?: number | null
}

interface Props {
  club: PublicClub
  /** Hoy en el club, YYYY-MM-DD. */
  today: string
  coaches: { id: string; name: string; specialty: string | null; bio: string | null; photo_url: string | null }[]
  athletes: { id: string; name: string; photo_url: string | null; jersey_number: number | null; technical_meta: Record<string, unknown> | null }[]
  categories: { id: string; name: string; description: string | null }[]
  media: { id: string; title: string; type: string; url: string; thumbnail_url: string | null }[]
  results: PublicMatch[]
  schedule: PublicMatch[]
  stats: { athletes: number; played: number; wins: number } | null
}

/** Página web del club. Muestra solo lo que el club eligió y que tiene contenido: nada de secciones vacías. */
export function ClubLandingPage({ club, today, coaches, athletes, categories, media, results, schedule, stats }: Props) {
  const vocab = getSportVocab(club.sport_type)
  const themeCss = clubThemeCss(club.primary_color, true)
  const signIn = `/${club.slug}/signin`
  const signInLabel = club.landing_cta_label?.trim() || 'Iniciar sesión'
  const place = [club.sport_type, club.city].filter(Boolean).join(' en ')
  const intro = club.landing_description?.trim() || club.description?.trim()
  const about = club.landing_show_about && club.description?.trim() !== intro ? club.description?.trim() : undefined
  // El código se escribe tal cual dentro de un script: solo pasa si tiene la forma de un ID de medición.
  const ga4 = club.analytics_ga4_id?.trim().match(/^[A-Z0-9-]+$/i)?.[0]
  const website = club.website?.trim()
  const contact = [
    { label: 'Dirección', value: [club.address, club.city, club.country].filter(Boolean).join(', ') },
    { label: 'Teléfono', value: club.phone, href: `tel:${club.phone?.replace(/[^\d+]/g, '')}` },
    { label: 'Correo', value: club.email, href: `mailto:${club.email}` },
    { label: 'Sitio web', value: website?.replace(/^https?:\/\//i, ''), href: website && (/^https?:\/\//i.test(website) ? website : `https://${website}`) },
  ].filter((item) => item.value)

  return (
    <div className="min-h-dvh bg-background text-base">
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      {ga4 && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga4}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4}');`}
          </Script>
        </>
      )}

      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2.5 px-4 md:px-6">
          <ClubMark name={club.name} logoUrl={club.logo_url?.trim() || null} />
          <span className="min-w-0 flex-1 truncate font-semibold">{club.name}</span>
          <Button asChild variant="outline"><Link href={signIn}>{signInLabel}</Link></Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-20 md:px-6 md:pb-28">
        <section className="pt-14 md:pt-20">
          {place && <p className="text-muted-foreground">{place}</p>}
          <h1 className="mt-2 max-w-3xl text-4xl font-semibold tracking-tight text-balance break-words md:text-5xl">
            {club.landing_headline?.trim() || `Bienvenido a ${club.name}`}
          </h1>
          {intro && <p className="mt-5 max-w-2xl text-lg text-pretty whitespace-pre-line text-muted-foreground">{intro}</p>}
          {club.landing_trial_enabled && (
            <Button asChild size="lg" className="mt-8"><a href="#clase-prueba">Pedir una clase de prueba</a></Button>
          )}
        </section>

        {(about || categories.length > 0) && (
          <Section title={about ? 'Sobre el club' : 'Categorías'}>
            {about && <p className="max-w-2xl text-pretty whitespace-pre-line text-muted-foreground">{about}</p>}
            {categories.length > 0 && (
              <ul className="mt-6 grid gap-x-8 gap-y-6 first:mt-0 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((category) => (
                  <li key={category.id} className="border-t pt-4">
                    <p className="font-medium">{category.name}</p>
                    {category.description && <p className="mt-1 text-pretty text-muted-foreground">{category.description}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        {coaches.length > 0 && (
          <Section title={vocab.coachPlural}>
            <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {coaches.map((coach) => (
                <li key={coach.id} className="flex gap-4">
                  <PersonAvatar name={coach.name} photoUrl={coach.photo_url} className="size-14 text-base" />
                  <div className="min-w-0">
                    <p className="font-medium break-words">{coach.name}</p>
                    {coach.specialty && <p className="text-muted-foreground">{coach.specialty}</p>}
                    {coach.bio && <p className="mt-2 text-sm text-pretty text-muted-foreground">{coach.bio}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {athletes.length > 0 && (
          <Section title={vocab.athletes}>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
              {athletes.map((athlete) => {
                // Solo camiseta y posición: el nivel o el peso de cada persona no se muestran en público.
                const who = vocab.isTeamSport ? sportIdentity(club.sport_type, athlete.technical_meta, athlete.jersey_number, true) : null
                const detail = [who?.title, who?.side].filter(Boolean).join(', ')
                return (
                  <li key={athlete.id} className="flex items-center gap-3">
                    <PersonAvatar name={athlete.name} photoUrl={athlete.photo_url} className="size-10" />
                    <div className="min-w-0">
                      <p className="font-medium break-words">{athlete.name}</p>
                      {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Section>
        )}

        {stats && (stats.athletes > 0 || stats.played > 0) && (
          <Section title="El club en cifras">
            <div className={stats.played > 0 ? 'text-sm' : 'text-sm sm:max-w-xs'}>
              <StatStrip
                label="El club en cifras"
                stats={[
                  { label: `${vocab.athletes} activos`, value: stats.athletes },
                  stats.played > 0 && { label: 'Partidos jugados', value: stats.played },
                  stats.played > 0 && { label: 'Victorias', value: stats.wins },
                ]}
              />
            </div>
          </Section>
        )}

        {(results.length > 0 || schedule.length > 0) && (
          <Section title="Partidos">
            <div className="grid gap-6 text-sm lg:grid-cols-2 lg:items-start">
              {schedule.length > 0 && <MatchPanel title="Próximos" matches={schedule} status="scheduled" today={today} />}
              {results.length > 0 && <MatchPanel title="Últimos resultados" matches={results} status="finished" today={today} />}
            </div>
          </Section>
        )}

        {media.length > 0 && (
          <Section title="Galería">
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 md:gap-x-6">
              {media.map((item) => <MediaTile key={item.id} item={item} />)}
            </ul>
          </Section>
        )}

        {club.landing_trial_enabled && (
          <Section id="clase-prueba" title="Clase de prueba">
            <div className="grid gap-8 md:grid-cols-2 md:gap-16">
              <div className="space-y-3 text-pretty text-muted-foreground">
                <p className="whitespace-pre-line">{club.landing_trial_description?.trim() || 'Déjanos tus datos y coordinamos tu primera clase.'}</p>
                {club.landing_trial_contact && <p>Si prefieres escribir o llamar: <span className="text-foreground">{club.landing_trial_contact}</span></p>}
              </div>
              <TrialForm clubId={club.id} />
            </div>
          </Section>
        )}

        {contact.length > 0 && (
          <Section title="Contacto">
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {contact.map(({ label, value, href }) => (
                <div key={label} className="border-t pt-4">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 font-medium break-words">
                    {href ? <a href={href} {...(label === 'Sitio web' && { target: '_blank', rel: 'noopener noreferrer' })} className="hover:underline">{value}</a> : value}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-8 text-sm text-muted-foreground md:px-6">
          <p>© {today.slice(0, 4)} {club.name}</p>
          <Link href="/" className="hover:text-foreground">Hecho con ApexLeap</Link>
        </div>
      </footer>
    </div>
  )
}

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 pt-16 md:pt-24">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

function MatchPanel({ title, matches, status, today }: { title: string; matches: PublicMatch[]; status: 'scheduled' | 'finished'; today: string }) {
  return (
    <Panel flush title={title}>
      <ul>
        {matches.map(({ home_score = null, away_score = null, ...match }) => {
          const score = matchScore({ is_home: match.is_home, home_score, away_score })
          const outcome = matchOutcome({ ...match, home_score, away_score, status }, today)
          return (
            <li key={match.id} className="flex items-center gap-4 border-t border-row px-4 py-2.5 md:px-5">
              <div className="w-14 shrink-0">
                <p className="font-medium">{dayMonth(match.match_date)}</p>
                <p className="text-xs text-muted-foreground">{dateDetail(match.match_date, null, today)}</p>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{match.opponent ?? 'Rival por definir'}</p>
                <p className="text-muted-foreground">{match.is_home ? 'Local' : 'Visita'}{match.location && `, ${match.location}`}</p>
              </div>
              {score && <span className="shrink-0 font-semibold tabular-nums">{score.ours}–{score.theirs}</span>}
              {score && <Badge variant={outcome.variant}>{outcome.label}</Badge>}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
