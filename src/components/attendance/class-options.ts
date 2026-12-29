import { WEEKDAYS, timeRange } from '@/components/calendar/format'
import { minutesSinceMidnightInTimeZone, parseTimeToMinutes, weekdayInTimeZone } from '@/lib/attendance/clubCheckIn'

export interface ScheduleOption {
  id: string
  name: string
  /** "HH:MM:SS" o "HH:MM" */
  start_time: string
  end_time: string
  /** 0 es domingo y 6, sábado. */
  day_of_week: number[]
}

export type ClassOption = { id: string; label: string; isToday: boolean }

const DAY = 24 * 60

/** Las clases con su próximo día: primero las de hoy (en curso, por empezar, terminadas) y luego las demás. */
export function classesByProximity(schedules: ScheduleOption[], timeZone: string): ClassOption[] {
  const now = new Date()
  const weekday = weekdayInTimeZone(now, timeZone)
  const clock = minutesSinceMidnightInTimeZone(now, timeZone)

  return schedules
    .map((s) => {
      const start = parseTimeToMinutes(s.start_time)
      const end = parseTimeToMinutes(s.end_time)
      const daysAway = Math.min(...s.day_of_week.map((d) => (d - weekday + 7) % 7))
      const isToday = daysAway === 0
      return {
        id: s.id,
        isToday,
        label: `${s.name} (${dayLabel(daysAway, weekday)}, ${timeRange(s.start_time, s.end_time)})`,
        order: !isToday ? (daysAway + 1) * DAY + start : end > clock ? start : DAY + (DAY - end),
      }
    })
    .sort((a, b) => a.order - b.order)
}

function dayLabel(daysAway: number, weekday: number): string {
  if (daysAway === 0) return 'hoy'
  if (daysAway === 1) return 'mañana'
  return WEEKDAYS[(weekday + daysAway) % 7] ?? 'sin días'
}
