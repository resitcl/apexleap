export type TeamRole = 'admin' | 'admin_athlete' | 'coach' | 'athlete'

/** Los roles de una cuenta, con lo que cada uno puede hacer. `athleteLabel`: cómo llama el club a su gente. */
export function roleOptions(athleteLabel: string): { value: TeamRole; label: string; hint: string }[] {
  const athlete = athleteLabel.toLowerCase()
  return [
    { value: 'admin', label: 'Administrador', hint: 'Ve y cambia todo el club, también los cobros. Es el único que puede eliminarlo.' },
    { value: 'admin_athlete', label: `Administrador y ${athlete}`, hint: 'Lo mismo, menos eliminar el club. Además tiene su ficha y su portal.' },
    { value: 'coach', label: 'Entrenador', hint: 'Clases, asistencia y fichas. El resto, según los permisos que le des.' },
    { value: 'athlete', label: athleteLabel, hint: 'Solo ve su portal.' },
  ]
}

export function roleLabel(role: string, athleteLabel: string): string {
  return roleOptions(athleteLabel).find((o) => o.value === role)?.label ?? role
}
