import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { partitionRosterByStarter } from '@/lib/roster-partition'
import { availability, type Semaforo } from './availability'

export type RosterPerson = {
  id: string
  number: number | null
  position: string | null
  is_captain: boolean
  is_starter?: boolean | null
  status: string
  athletes: { id: string; name: string; health_status?: string | null } | null
  semaforo?: Semaforo
}

/** Lo que respondió a la citación. Si confirmó no se dice: es lo esperado. */
const ANSWER: Record<string, string> = {
  called: 'Sin confirmar', pending: 'Sin confirmar', absent: 'Ausente', declined: 'No disponible',
}

const URGENCY: Record<Semaforo, number> = { red: 0, yellow: 1, green: 2 }

/** Los citados, titulares y suplentes. A quien administra le muestra quién puede jugar y lo lleva a cada ficha. */
export function RosterPeople({ people, isStaff, viewerAthleteId }: {
  people: RosterPerson[]
  isStaff: boolean
  viewerAthleteId?: string | null
}) {
  const { titulares, suplentes } = partitionRosterByStarter(people)
  const numbered = people.some((p) => p.number != null)
  return (
    <div className="space-y-4">
      {[{ title: 'Titulares', group: titulares }, { title: 'Suplentes', group: suplentes }].map(({ title, group }) => group.length > 0 && (
        <section key={title}>
          <h3 className="mb-1 text-xs font-medium text-muted-foreground">{title}</h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-x-6">
            {[...group].sort((a, b) => URGENCY[a.semaforo ?? 'green'] - URGENCY[b.semaforo ?? 'green']).map((p) => (
              <Person key={p.id} person={p} numbered={numbered} isStaff={isStaff} isMe={!!viewerAthleteId && p.athletes?.id === viewerAthleteId} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Person({ person, numbered, isStaff, isMe }: { person: RosterPerson; numbered: boolean; isStaff: boolean; isMe: boolean }) {
  const details = [person.position, person.is_captain && 'Capitán', ANSWER[person.status]].filter(Boolean).join(', ')
  const state = isStaff && person.athletes && person.semaforo
    ? availability({ semaforo: person.semaforo, health_status: person.athletes.health_status })
    : null
  const name = person.athletes?.name ?? 'Ficha eliminada'
  return (
    <li className="relative -mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1 has-[a]:hover:bg-accent">
      {numbered && <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">{person.number}</span>}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          {isStaff && person.athletes ? (
            <Link
              href={`/dashboard/athletes/${person.athletes.id}`}
              className="truncate outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
            >
              {name}
            </Link>
          ) : <span className="truncate">{name}</span>}
          {isMe && <Badge>Tú</Badge>}
        </p>
        {(details || state) && (
          <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
            {details && <span>{details}</span>}
            {state && <span className={state.className}>{state.label}</span>}
          </p>
        )}
      </div>
    </li>
  )
}
