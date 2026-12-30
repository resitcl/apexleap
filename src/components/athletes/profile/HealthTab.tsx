import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { DataList, Panel, rowClass } from '@/components/ui/page-kit'
import { formatDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { AthleteProfile, ProfileInjury } from './data'
import { HealthStatusPicker, NewInjuryButton, ResolveInjuryButton } from './HealthActions'
import { INJURY_SEVERITIES } from './injuries'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

export function HealthTab({ profile, timeZone }: { profile: AthleteProfile; timeZone: string }) {
  const { id, name, injuries, archivedAt } = profile
  const active = injuries.filter((i) => !i.actual_recovery)

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel
        flush
        title="Lesiones"
        aside={!archivedAt && <NewInjuryButton athleteId={id} person={name} timeZone={timeZone} />}
      >
        {injuries.length === 0 ? (
          <p className="border-t border-row px-4 py-10 text-center text-muted-foreground md:px-5">No tiene lesiones registradas.</p>
        ) : (
          <ul>
            {[...active, ...injuries.filter((i) => i.actual_recovery)].map((injury) => (
              <li key={injury.id} className={cn(rowClass, 'border-t')}>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-medium break-words">{injury.diagnosis}</p>
                  <p className="text-muted-foreground">{period(injury)}</p>
                  {injury.notes && <p className="text-muted-foreground whitespace-pre-line">{injury.notes}</p>}
                </div>
                {injury.actual_recovery ? (
                  <Badge variant="success">Recuperada</Badge>
                ) : archivedAt ? (
                  <Badge variant="warning">En curso</Badge>
                ) : (
                  <ResolveInjuryButton athleteId={id} person={name} injury={injury} last={active.length === 1} />
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 max-lg:order-first">
        <Panel title="Estado de salud">
          <HealthStatusPicker athleteId={id} current={profile.health} disabled={!!archivedAt} />
        </Panel>
        <Panel
          title="Contacto de emergencia"
          aside={!archivedAt && <Link href={`/dashboard/athletes/${id}/edit`} className="font-medium text-primary hover:underline">{profile.emergencyContact ? 'Editar' : 'Agregar'}</Link>}
        >
          {profile.emergencyContact || profile.emergencyPhone ? (
            <DataList
              items={[
                { label: 'Nombre', value: profile.emergencyContact || 'Sin registrar' },
                { label: 'Teléfono', value: profile.emergencyPhone ? <a href={`tel:${profile.emergencyPhone.replace(/\s/g, '')}`} className="hover:underline">{profile.emergencyPhone}</a> : 'Sin registrar' },
              ]}
            />
          ) : (
            <p className="text-muted-foreground">No sabemos a quién llamar si le pasa algo.</p>
          )}
        </Panel>
      </div>
    </div>
  )
}

/** «Rodilla, moderada. Desde el 3 dic 2026, alta estimada el 20 ene 2027.» */
function period(injury: ProfileInjury): string {
  const about = [injury.body_part, INJURY_SEVERITIES[injury.severity ?? '']].filter(Boolean).join(', ')
  const since = formatDay(injury.start_date, DATE)
  const dates = injury.actual_recovery
    ? `${since} al ${formatDay(injury.actual_recovery, DATE)}`
    : `Desde el ${since}${injury.estimated_recovery ? `, alta estimada el ${formatDay(injury.estimated_recovery, DATE)}` : ''}`
  return about ? `${about}. ${dates}` : dates
}
