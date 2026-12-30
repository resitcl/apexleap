import { isBjj } from '@/lib/belt-progression'
import { getSportFieldDisplayValue } from '@/lib/sport-fields'
import { sportName } from '@/lib/sport-vocab'

const BELT_SPORTS = ['Jiu-Jitsu', 'Karate', 'Taekwondo', 'Judo']

const text = (value: unknown) => (typeof value === 'string' && value.trim()) || null
export const lowerFirst = (value: string) => value.charAt(0).toLowerCase() + value.slice(1)

export type SportIdentity = {
  /** «Cinturón azul», «Camiseta 7», «Nivel intermedio». */
  title: string
  /** «2 grados», «Base». */
  side: string | null
  belt?: string
  stripes?: number
}

/** Lo que identifica a la persona en su deporte: cinturón, camiseta, récord o nivel. */
export function sportIdentity(
  sport: string | null,
  meta: Record<string, unknown> | null,
  jerseyNumber: number | string | null,
  isTeamSport: boolean,
): SportIdentity | null {
  if (!sport) return null
  const data = meta ?? {}
  const value = (key: string) => (data[key] ? text(getSportFieldDisplayValue(sport, key, data[key])) : null)

  if (BELT_SPORTS.includes(sportName(sport))) {
    const belt = text(data.belt)
    if (!belt) return null
    const stripes = isBjj(sport) ? Number(data.stripes) || 0 : undefined
    return {
      title: `Cinturón ${lowerFirst(value('belt') ?? belt)}`,
      side: stripes ? `${stripes} ${stripes === 1 ? 'grado' : 'grados'}` : null,
      belt,
      stripes,
    }
  }

  if (isTeamSport) {
    const number = text(String(jerseyNumber ?? ''))
    const position = text(data.position) ?? value('preferred_positions')
    if (!number && !position) return null
    return number ? { title: `Camiseta ${number}`, side: position } : { title: position!, side: null }
  }

  const level = value('level')
  const details = [
    text(data.fights) && `Récord ${text(data.fights)}`,
    level && `Nivel ${lowerFirst(level)}`,
    value('weight_class') ?? text(data.specialty) ?? text(data.best_event),
    text(data.ranking) && `Ranking ${text(data.ranking)}`,
  ].filter((detail): detail is string => !!detail)
  return details.length > 0 ? { title: details[0], side: details[1] ?? null } : null
}
