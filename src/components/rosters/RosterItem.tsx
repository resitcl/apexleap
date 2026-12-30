import Link from 'next/link'
import { clock, longDate } from '@/components/matches/match-info'
import { Badge } from '@/components/ui/badge'
import type { SportVocab } from '@/lib/sport-vocab'
import { cn } from '@/lib/utils'
import { availabilitySummary, calledCount } from './availability'
import { CallUpButton } from './CallUpButton'
import { LIVE_STATUSES, type LiveScore } from './live-score'
import type { EditableRoster } from './RosterForm'
import { RosterMenu } from './RosterMenu'
import { RosterPeople, type RosterPerson } from './RosterPeople'

/** Una nómina en una lista. Si es de un partido, su nombre lleva a él. */
export function RosterItem({ roster, people, today, competition, live, showPeople = true, isStaff, vocab, className }: {
  roster: EditableRoster
  people: RosterPerson[]
  /** Fecha de hoy en el club, YYYY-MM-DD. */
  today: string
  competition: { id: string; name: string } | null
  /** Solo dentro de la competencia: ahí se lleva el marcador en vivo y no hace falta nombrarla. */
  live?: { competitionId: string; clubName: string; score: LiveScore | null }
  showPeople?: boolean
  isStaff: boolean
  vocab: SportVocab
  className?: string
}) {
  const Heading = live ? 'h3' : 'h2'
  const isToday = roster.match_date === today
  const when = [
    !isToday && longDate(roster.match_date, roster.match_date.slice(0, 4) !== today.slice(0, 4)),
    clock(roster.match_time),
    roster.venue,
  ].filter(Boolean).join(', ')
  const score = live?.score && live.score.status !== 'upcoming' ? live.score : null

  return (
    <li className={cn('border-row px-4 py-4 not-first:border-t md:px-5', className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Heading className="min-w-0 font-semibold">
              {roster.linked_match_id
                ? <Link href={`/dashboard/matches/${roster.linked_match_id}`} className="rounded-md outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50">{roster.name}</Link>
                : roster.name}
            </Heading>
            {isToday && <Badge variant="info">Hoy</Badge>}
            {score && (
              <Badge variant={score.status === 'live' ? 'info' : 'secondary'}>
                {LIVE_STATUSES.find((s) => s.value === score.status)?.label} {score.home}–{score.away}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground">
            {when}
            {!live && competition && (
              <>{when && ', '}<Link href={`/dashboard/competitions/${competition.id}`} className="hover:text-foreground hover:underline">{competition.name}</Link></>
            )}
          </p>
          <p className="text-muted-foreground">
            {!people.length ? 'Todavía no hay nadie citado' : isStaff ? availabilitySummary(people) : calledCount(people.length)}
          </p>
        </div>
        {isStaff && (
          <div className="flex items-center gap-1">
            <CallUpButton rosterId={roster.id} rosterName={roster.name} competitionId={roster.competition_id} people={people} vocab={vocab} />
            <RosterMenu roster={roster} people={people} competitionName={competition?.name ?? null} live={live} vocab={vocab} />
          </div>
        )}
      </div>
      {showPeople && people.length > 0 && <div className="mt-4"><RosterPeople people={people} isStaff={isStaff} /></div>}
    </li>
  )
}
