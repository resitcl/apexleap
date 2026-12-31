import type { SportVocab } from '@/lib/sport-vocab'

export type TeamRole = 'admin' | 'admin_athlete' | 'coach' | 'athlete'

/** Los roles de una cuenta, con lo que cada uno puede hacer. */
export function roleOptions(vocab: SportVocab): { value: TeamRole; label: string; hint: string }[] {
  return [
    { value: 'admin', label: 'Administrador', hint: 'Ve y cambia todo, también los cobros. Es el único que puede eliminar la cuenta completa.' },
    { value: 'admin_athlete', label: `Administrador y ${vocab.athlete.toLowerCase()}`, hint: 'Lo mismo, menos eliminar la cuenta completa. Además tiene su ficha y su portal.' },
    { value: 'coach', label: vocab.coach, hint: 'Clases, asistencia y fichas. El resto, según los permisos que le des.' },
    { value: 'athlete', label: vocab.athlete, hint: 'Solo ve su portal.' },
  ]
}

export function roleLabel(role: string, vocab: SportVocab): string {
  return roleOptions(vocab).find((o) => o.value === role)?.label ?? role
}

/** Lo que se hizo y qué pasó con las fichas de la persona: «Rol cambiado. Se archivó la ficha de Ana Soto.». */
export function withRecords(done: string, { archived, kept }: { archived: string[]; kept: string[] }): string {
  const notes = [
    archived.length > 0 && `Se archivó la ficha de ${archived.join(' y la de ')}.`,
    kept.length > 0 && `La ficha de ${kept.join(' y la de ')} sigue activa.`,
  ].filter(Boolean)
  return notes.length > 0 ? `${done}. ${notes.join(' ')}` : done
}
