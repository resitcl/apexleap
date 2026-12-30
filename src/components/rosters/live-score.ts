/** El marcador en vivo de una nómina. Se guarda como texto en sus notas. */
export type LiveScore = { home: number; away: number; status: 'upcoming' | 'live' | 'finished' }

export const LIVE_STATUSES: { value: LiveScore['status']; label: string }[] = [
  { value: 'upcoming', label: 'Por jugar' },
  { value: 'live', label: 'En vivo' },
  { value: 'finished', label: 'Finalizado' },
]

export function parseLiveScore(notes: string | null | undefined): LiveScore | null {
  try {
    const value = JSON.parse(notes ?? '')
    return typeof value?.home === 'number' && typeof value.away === 'number' ? value : null
  } catch {
    return null
  }
}
