import { competitionType } from '@/components/competitions/labels'
import { isRosterTitular } from '@/lib/roster-partition'

/** Cómo se le dice al alumno lo que guarda su citación a un partido. */

/** Lo que falta de su parte. Si está confirmado no se dice: es lo esperado. */
const ANSWER: Record<string, string> = {
  called: 'Sin confirmar', pending: 'Sin confirmar', absent: 'Ausente', declined: 'No disponible',
}

export const callUpAnswer = (status: string): string | undefined => ANSWER[status]

/** «Titular, capitán, número 9, delantero» */
export function callUpRole({ is_starter, is_captain, number, position }: {
  is_starter?: boolean | null
  is_captain: boolean
  number: number | null
  position: string | null
}): string {
  return [
    isRosterTitular(is_starter) ? 'Titular' : 'Suplente',
    is_captain && 'capitán',
    number != null && `número ${number}`,
    position,
  ].filter(Boolean).join(', ')
}

/** «Liga, Apertura 2026» */
export const competitionName = ({ type, name }: { type: string; name: string }) =>
  [competitionType(type), name].filter(Boolean).join(', ')
