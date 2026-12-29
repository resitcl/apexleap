import { Belt } from '@/components/athlete/belt-visual'
import { Panel } from '@/components/ui/page-kit'
import { getSportFieldDisplayValue } from '@/lib/sport-fields'

const BELT_SPORTS = ['Jiu-Jitsu', 'Karate', 'Taekwondo', 'Judo']

const text = (value: unknown) => (typeof value === 'string' && value.trim()) || null
const lowerFirst = (value: string) => value.charAt(0).toLowerCase() + value.slice(1)

/** Lo que identifica a la persona en su deporte: cinturón, camiseta, récord o nivel. */
function identity(sport: string, meta: Record<string, unknown>, jerseyNumber: number | string | null, isTeamSport: boolean) {
  const value = (key: string) => (meta[key] ? text(getSportFieldDisplayValue(sport, key, meta[key])) : null)

  if (BELT_SPORTS.includes(sport)) {
    const belt = text(meta.belt)
    if (!belt) return null
    const stripes = sport === 'Jiu-Jitsu' ? Number(meta.stripes) || 0 : undefined
    return {
      title: `Cinturón ${lowerFirst(value('belt') ?? belt)}`,
      side: stripes ? `${stripes} ${stripes === 1 ? 'grado' : 'grados'}` : null,
      belt,
      stripes,
    }
  }

  if (isTeamSport) {
    const number = text(String(jerseyNumber ?? ''))
    const position = text(meta.position) ?? value('preferred_positions')
    if (!number && !position) return null
    return number ? { title: `Camiseta ${number}`, side: position } : { title: position!, side: null }
  }

  const level = value('level')
  const details = [
    text(meta.fights) && `Récord ${text(meta.fights)}`,
    level && `Nivel ${lowerFirst(level)}`,
    value('weight_class') ?? text(meta.specialty) ?? text(meta.best_event),
    text(meta.ranking) && `Ranking ${text(meta.ranking)}`,
  ].filter(Boolean)
  return details.length > 0 ? { title: details[0], side: details[1] ?? null } : null
}

/** Ficha deportiva del inicio, con dos cifras de asistencia. */
export function AthleteIdentityCard({ sportType, isTeamSport, technicalMeta, jerseyNumber, sessions, thisMonth, perWeek, className }: {
  sportType: string | null
  isTeamSport: boolean
  technicalMeta: Record<string, unknown> | null
  jerseyNumber: number | string | null
  /** Cómo se llaman las clases en este deporte, en plural. */
  sessions: string
  thisMonth: number
  /** Promedio de las últimas ocho semanas. */
  perWeek: number
  className?: string
}) {
  const who = sportType ? identity(sportType, technicalMeta ?? {}, jerseyNumber, isTeamSport) : null
  const figures = [
    { value: thisMonth, label: `${sessions} este mes` },
    { value: perWeek, label: `${sessions} por semana` },
  ]

  return (
    <Panel
      title={who?.title ?? 'Tu asistencia'}
      aside={who?.side && <span className="text-muted-foreground">{who.side}</span>}
      className={className}
    >
      {who?.belt && (
        <div className="mb-4">
          <Belt belt={who.belt} stripes={who.stripes} label={[who.title, who.side].filter(Boolean).join(', ')} />
        </div>
      )}
      <dl className="grid grid-cols-2 gap-3">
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
