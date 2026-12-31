import { addDaysYmd, parseYmd, startOfDayInTimeZone } from '@/lib/billing-utils'

/**
 * Reglas sobre un alumno que comparten varias pantallas. Los avisos del Inicio y el filtro «Mostrar
 * solo» de Alumnos parten de aquí: si el aviso dice «3 alumnos», la lista muestra a esos 3.
 */

export const ATHLETE_STATUS_LABELS: Record<string, string> = {
  active: 'Activo', suspended: 'Suspendido', inactive: 'Inactivo', archived: 'Dado de baja',
}
export const HEALTH_LABELS: Record<string, string> = { healthy: 'Apto', observation: 'En observación', injured: 'Lesionado' }

/** El estado que se muestra. La baja manda sobre el que quedó guardado. */
export const shownStatus = (athlete: { status: string; archived_at: string | null }) => (athlete.archived_at ? 'archived' : athlete.status)

/** Vino alguna vez, pero hace más de 30 días que no viene. */
export function isAbsent(lastAttendance: string | null | undefined, today: string, timeZone: string): boolean {
  return !!lastAttendance && new Date(lastAttendance) < startOfDayInTimeZone(addDaysYmd(today, -30), timeZone)
}

export function lacksEmergencyContact(athlete: { emergency_contact?: string | null; emergency_phone?: string | null }): boolean {
  return !athlete.emergency_contact || !athlete.emergency_phone
}

/** Años cumplidos al día `today` (AAAA-MM-DD). */
export function ageOn(birthDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4))
  return today.slice(5, 10) < birthDate.slice(5, 10) ? years - 1 : years
}

/**
 * Semanas consecutivas con al menos una clase; `days` va como AAAA-MM-DD. La semana en curso suma si ya
 * vino, pero no corta la cuenta si todavía no.
 */
export function weeksInARow(days: string[], today: string): number {
  const monday = (ymd: string) => addDaysYmd(ymd, -((parseYmd(ymd).getDay() + 6) % 7))
  const weeks = new Set(days.map(monday))
  let week = monday(today)
  if (!weeks.has(week)) week = addDaysYmd(week, -7)
  let count = 0
  for (; weeks.has(week); week = addDaysYmd(week, -7)) count += 1
  return count
}

/** La suscripción que manda: la activa, la pausada o, si no hay, la última que tuvo. */
export function currentSubscription<T extends { status: string; created_at?: string | null }>(subscriptions: T[]): T | null {
  return subscriptions.find((s) => s.status === 'active')
    ?? subscriptions.find((s) => s.status === 'paused')
    ?? subscriptions.reduce<T | null>((last, s) => (!last || (s.created_at ?? '') > (last.created_at ?? '') ? s : last), null)
}

/**
 * Quita fichas repetidas de una misma persona (mismo usuario o mismo correo). Se queda con la que está
 * vinculada a una cuenta.
 */
export function dedupeAthletes<T extends { user_id: string | null; email: string | null }>(rows: T[]): T[] {
  const users = new Set<string>()
  const emails = new Set<string>()
  const kept = new Set<T>()
  for (const row of [...rows].sort((a, b) => Number(!a.user_id) - Number(!b.user_id))) {
    const email = row.email?.trim().toLowerCase()
    if (row.user_id ? users.has(row.user_id) : email && emails.has(email)) continue
    if (row.user_id) users.add(row.user_id)
    if (email) emails.add(email)
    kept.add(row)
  }
  return rows.filter((row) => kept.has(row))
}
