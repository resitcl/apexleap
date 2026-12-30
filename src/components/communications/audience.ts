import type { CommunicationsAthlete, MessageAudience } from '@/lib/actions/communications'

/** A quién va el mensaje, tal como se arma en pantalla. Cambiar de opción no borra lo elegido en las otras. */
export interface AudienceDraft {
  type: MessageAudience['type']
  status: string
  subscriptionStatus: string
  planId: string
  categoryId: string
  athleteIds: string[]
}

export const EVERYONE: AudienceDraft = { type: 'all', status: '', subscriptionStatus: '', planId: '', categoryId: '', athleteIds: [] }

/** Lo que se envía al servidor, que vuelve a buscar a las personas por su cuenta. */
export function toAudience(draft: AudienceDraft): MessageAudience {
  if (draft.type === 'all') return { type: 'all' }
  if (draft.type === 'selection') return { type: 'selection', athleteIds: draft.athleteIds }
  return {
    type: 'filter',
    status: draft.status || null,
    subscriptionStatus: draft.subscriptionStatus || null,
    planId: draft.planId || null,
    categoryId: draft.categoryId || null,
  }
}

/** La misma regla que usa el servidor (`matchesAudience`), para mostrar cuántos lo reciben antes de enviar. */
export function isIncluded(draft: AudienceDraft, person: CommunicationsAthlete): boolean {
  if (draft.type === 'all') return true
  if (draft.type === 'selection') return draft.athleteIds.includes(person.id)
  if (draft.status && person.status !== draft.status) return false
  if (draft.planId && person.planId !== draft.planId) return false
  if (draft.categoryId && person.categoryId !== draft.categoryId) return false
  if (draft.subscriptionStatus === 'overdue') return person.debt > 0
  if (draft.subscriptionStatus === 'active') return !!person.planId
  if (draft.subscriptionStatus === 'none') return !person.planId
  return true
}
