export const dynamic = "force-dynamic"

import { getVenues } from "@/lib/actions/venues"
import { getClubInfo, requireClubStaffPage } from "@/lib/actions/club-context"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Callout, EmptyState, Page, RowList, rowClass } from "@/components/ui/page-kit"
import { ExportVenuesButton } from "@/components/venues/ExportVenuesButton"
import { NewVenueForm } from "@/components/venues/NewVenueForm"
import { VenueActions } from "@/components/venues/VenueActions"

export const metadata = { title: "Sedes" }

type Venue = Awaited<ReturnType<typeof getVenues>>[number]

function activeClasses(venue: Venue): number {
  const schedules = (venue as unknown as { schedules: { is_active: boolean }[] | null }).schedules ?? []
  return schedules.filter((s) => s.is_active).length
}

function openingHours({ opening_time: opens, closing_time: closes }: Venue): string | null {
  const hour = (time: string) => time.slice(0, 5)
  if (opens && closes) return `${hour(opens)} a ${hour(closes)}`
  if (opens) return `Abre a las ${hour(opens)}`
  return closes ? `Cierra a las ${hour(closes)}` : null
}

export default async function VenuesPage() {
  await requireClubStaffPage()
  let venues: Venue[] = []
  let clubInfo = { id: '', name: 'Club', slug: 'club', logo_url: null as string | null }
  let failed = false

  try {
    ;[venues, clubInfo] = await Promise.all([getVenues(), getClubInfo()])
  } catch {
    failed = true
  }

  return (
    <Page>
      <PageHeader
        more={venues.length > 0 && (
          <ExportVenuesButton venues={venues.map((v) => ({ ...v, activeSessions: activeClasses(v) }))} />
        )}
        actions={venues.length > 0 && <NewVenueForm />}
      />

      {failed ? (
        <Callout tone="danger">No se pudieron cargar las sedes. Actualiza la página para intentarlo de nuevo.</Callout>
      ) : venues.length === 0 ? (
        <EmptyState
          title="Aún no hay sedes"
          description="Agrega el lugar donde entrena el club para asignarle clases y usar su código QR de asistencia."
          action={<NewVenueForm />}
        />
      ) : (
        <RowList>
          {venues.map((venue) => {
            const classes = activeClasses(venue)
            return (
              <li key={venue.id} className={rowClass}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="min-w-0 font-medium break-words">{venue.name}</h2>
                    {venue.is_home_venue && <Badge variant="outline">Principal</Badge>}
                    {!venue.is_active && <Badge variant="secondary">Inactiva</Badge>}
                  </div>
                  {venue.address && (
                    <p className="text-muted-foreground">{[venue.address, venue.city].filter(Boolean).join(', ')}</p>
                  )}
                  <p className="text-muted-foreground">
                    {[
                      venue.capacity && `Aforo ${venue.capacity}`,
                      openingHours(venue),
                      classes === 0 ? 'Sin clases' : `${classes} ${classes === 1 ? 'clase' : 'clases'}`,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {venue.is_active && !(venue.lat && venue.lng) && (
                    <p className="text-warning">Falta ubicarla en el mapa para validar la asistencia con código QR.</p>
                  )}
                </div>
                <VenueActions venue={venue} clubName={clubInfo.name} clubSlug={clubInfo.slug} />
              </li>
            )
          })}
        </RowList>
      )}
    </Page>
  )
}
