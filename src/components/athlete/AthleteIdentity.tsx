import Link from 'next/link'
import { Belt } from '@/components/athlete/belt-visual'
import { BeltGoals } from '@/components/graduations/BeltGoals'
import { Button } from '@/components/ui/button'
import type { BeltProgress } from '@/lib/belt-progression'
import { sportIdentity } from '@/lib/sport-identity'

/** Parte alta del inicio del alumno: su ficha deportiva, cuánto le falta para graduarse y dos cifras de asistencia. */
export function AthleteIdentity({ sportType, isTeamSport, technicalMeta, jerseyNumber, progress, noun, thisMonth, perWeek }: {
  sportType: string | null
  isTeamSport: boolean
  technicalMeta: Record<string, unknown> | null
  jerseyNumber: number | string | null
  /** En jiu-jitsu, cuánto le falta para su próximo grado y cinturón. */
  progress?: BeltProgress | null
  /** Cómo se llaman las clases en este deporte. */
  noun: { one: string; many: string }
  thisMonth: number
  /** Promedio de sus últimas semanas. */
  perWeek: number
}) {
  const who = sportIdentity(sportType, technicalMeta, jerseyNumber, isTeamSport)
  const fullName = [who?.title, who?.side].filter(Boolean).join(', ')
  const figures = [
    { value: thisMonth, label: `${thisMonth === 1 ? noun.one : noun.many} este mes` },
    { value: perWeek, label: `${perWeek === 1 ? noun.one : noun.many} por semana` },
  ]

  return (
    <div className="flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-end lg:gap-12">
      {who && (
        <section aria-label="Tu ficha deportiva" className="flex flex-col gap-4">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h2 className="text-base font-medium">{fullName}</h2>
            {progress && <Button asChild variant="secondary" size="sm"><Link href="/dashboard/athlete/progress">Ver progreso</Link></Button>}
          </div>
          {who.belt && <Belt belt={who.belt} stripes={who.stripes} label={fullName} large />}
          {progress && <BeltGoals progress={progress} isOwn />}
        </section>
      )}
      <dl className="grid grid-cols-2 gap-4">
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col-reverse justify-end">
            <dt className="mt-2 text-base font-medium">{f.label}</dt>
            <dd className="display text-[4rem] tabular-nums md:text-[5.25rem]">
              {f.value.toLocaleString('es-CL', { maximumFractionDigits: 1 })}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
