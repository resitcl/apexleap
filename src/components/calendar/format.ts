import { formatDay } from '@/lib/format'

/** Textos de los días y las horas, compartidos por el calendario, la asistencia y la pantalla del profesor. */

export const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** Días como los guarda la base (0 es domingo), con la semana partiendo el lunes. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0]

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** «Lun». La planilla de importación escribe el domingo como 7, y hay clases guardadas así. */
export const shortWeekday = (day: number) => capitalize(WEEKDAYS[day % 7].slice(0, 3))

/** Día de la semana de una fecha AAAA-MM-DD, sin que la zona horaria la corra. */
export const weekdayOf = (ymd: string) => new Date(`${ymd.slice(0, 10)}T12:00:00Z`).getUTCDay()

/** «martes 29 de diciembre». */
export const longDay = (ymd: string) =>
  formatDay(ymd, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')

/** «08:00» desde `08:00:00`. */
export const hhmm = (time: string | null | undefined) => (time ?? '').slice(0, 5)

/** «08:00 a 09:30», o solo la hora de inicio si no se sabe cuándo termina. */
export const timeRange = (start: string | null | undefined, end: string | null | undefined) =>
  [hhmm(start), hhmm(end)].filter(Boolean).join(' a ')

/** «Ana, Beto y Carla». */
export const listOf = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}` : (items[0] ?? '')

/** «Lunes, miércoles y viernes». */
export function dayNames(days: number[]): string {
  const sorted = WEEK.filter((d) => days.includes(d))
  if (sorted.length === 7) return 'Todos los días'
  if (sorted.join() === '1,2,3,4,5') return 'Lunes a viernes'
  return capitalize(listOf(sorted.map((d) => WEEKDAYS[d])))
}

/** Sin `tournament`: los torneos y partidos oficiales se crean en Campeonatos. */
export const EVENT_TYPES = [
  { value: 'seminar', label: 'Seminario' },
  { value: 'workshop', label: 'Taller' },
  { value: 'meeting', label: 'Reunión' },
  { value: 'graduation', label: 'Graduación o examen' },
  { value: 'open_mat', label: 'Open mat o entrenamiento libre' },
  { value: 'friendly', label: 'Encuentro amistoso' },
  { value: 'exhibition', label: 'Exhibición' },
  { value: 'other', label: 'Otro' },
]

/** Nombre del tipo de un evento guardado. Los de tipo «otro» se quedan en «Evento». */
export function eventTypeLabel(type: string): string {
  if (type === 'tournament') return 'Campeonato'
  if (type === 'other') return 'Evento'
  return EVENT_TYPES.find((t) => t.value === type)?.label ?? 'Evento'
}

export const ACCESS_RULES: Record<string, string> = {
  subscription: 'Con suscripción activa',
  open: 'Abierta para todos',
  profile: 'Con perfil completo',
}
