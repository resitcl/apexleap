import Link from 'next/link'
import { CallUpButton } from '@/components/rosters/CallUpButton'
import { RosterPeople, type RosterPerson } from '@/components/rosters/RosterPeople'
import { Callout, Panel } from '@/components/ui/page-kit'
import { isRosterTitular } from '@/lib/roster-partition'
import type { SportVocab } from '@/lib/sport-vocab'
import { CreateMatchRosterButton } from './CreateMatchRosterButton'
import type { EditableMatchRow } from './EditMatchDialog'

export type MatchRosterData = {
  id: string
  name: string
  roster_athletes: RosterPerson[] | null
}

/** Quiénes están citados a un partido. Al alumno le dice primero si está en la lista. */
export function MatchRosterPanel({ match, competition, roster, isStaff, viewerAthleteId, vocab, className }: {
  match: EditableMatchRow
  competition: { id: string; name: string } | null
  roster: MatchRosterData | null
  isStaff: boolean
  viewerAthleteId: string | null
  vocab: SportVocab
  className?: string
}) {
  const people = roster?.roster_athletes ?? []
  const me = viewerAthleteId ? people.find((p) => p.athletes?.id === viewerAthleteId) : undefined
  const canCreate = isStaff && match.status === 'scheduled'
  const noun = vocab.roster.toLowerCase()

  return (
    <Panel
      title={vocab.roster}
      className={className}
      aside={isStaff && (roster
        ? <CallUpButton rosterId={roster.id} rosterName={roster.name} competitionId={match.competition_id} people={people} vocab={vocab} />
        : canCreate && <CreateMatchRosterButton match={match} vocab={vocab} />)}
    >
      {!isStaff && viewerAthleteId && people.length > 0 && (
        me
          ? <Callout tone="success" className="mb-4">Estás en la {noun} como {isRosterTitular(me.is_starter) ? 'titular' : 'suplente'}.</Callout>
          : <p className="mb-4 text-muted-foreground">No estás en la {noun} de este partido.</p>
      )}
      {people.length > 0 && <RosterPeople people={people} isStaff={isStaff} viewerAthleteId={viewerAthleteId} />}
      {roster && !people.length && <p className="text-muted-foreground">Todavía no hay nadie citado.</p>}
      {!roster && (
        <p className="text-muted-foreground">
          {isStaff && !canCreate ? (
            competition
              ? <>Este partido no tiene {noun}. Puedes crearla desde <Link href={`/dashboard/competitions/${competition.id}`} className="font-medium text-primary hover:underline">{competition.name}</Link>.</>
              : `Este partido no tiene ${noun}. Para crearla, vuelve a dejarlo como programado.`
          ) : `Todavía no hay ${noun}.`}
        </p>
      )}
    </Panel>
  )
}
