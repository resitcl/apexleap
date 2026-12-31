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

/** Lo que se hizo y, si la persona dejó de ser alumno, de quién era la ficha que se archivó. */
export function withArchived(done: string, names: string[]): string {
  return names.length > 0 ? `${done}. Se archivó la ficha de ${names.join(' y la de ')}.` : done
}
