import Link from 'next/link'
import { Belt } from '@/components/athlete/belt-visual'
import { BeltGoals } from '@/components/graduations/BeltGoals'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/page-kit'
import type { BeltProgress } from '@/lib/belt-progression'
import { sportIdentity } from '@/lib/sport-identity'
import { cn } from '@/lib/utils'

/** Ficha deportiva del inicio, con dos cifras de asistencia. */
export function AthleteIdentityCard({ sportType, isTeamSport, technicalMeta, jerseyNumber, progress, sessions, thisMonth, perWeek, className }: {
  sportType: string | null
  isTeamSport: boolean
  technicalMeta: Record<string, unknown> | null
  jerseyNumber: number | string | null
  /** En jiu-jitsu, cuánto le falta para su próximo grado y cinturón. */
  progress?: BeltProgress | null
  /** Cómo se llaman las clases en este deporte, en plural. */
  sessions: string
  thisMonth: number
  /** Promedio de las últimas ocho semanas. */
  perWeek: number
  className?: string
}) {
  const who = sportIdentity(sportType, technicalMeta, jerseyNumber, isTeamSport)
  const fullName = [who?.title, who?.side].filter(Boolean).join(', ')
  const figures = [
    { value: thisMonth, label: `${sessions} este mes` },
    { value: perWeek, label: `${sessions} por semana` },
  ]

  return (
    <Panel
      title={!who ? 'Tu asistencia' : progress ? fullName : who.title}
      aside={progress
        ? <Button asChild variant="ghost" size="sm" className="-mr-2"><Link href="/dashboard/athlete/progress">Ver progreso</Link></Button>
        : who?.side && <span className="text-muted-foreground">{who.side}</span>}
      className={className}
    >
      {who?.belt && (
        <div className="mb-4">
          <Belt belt={who.belt} stripes={who.stripes} label={fullName} />
        </div>
      )}
      {progress && <BeltGoals progress={progress} isOwn />}
      <dl className={cn('grid grid-cols-2 gap-3', progress && 'mt-5 border-t border-row pt-4')}>
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col-reverse justify-end">
            <dt className="text-muted-foreground">{f.label}</dt>
            <dd className="text-2xl font-semibold tracking-[-0.01em] tabular-nums">
              {f.value.toLocaleString('es-CL', { maximumFractionDigits: 1 })}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
