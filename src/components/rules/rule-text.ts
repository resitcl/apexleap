/** Las reglas dichas en palabras, a partir de los códigos con que se guardan. */

export const RULE_TYPES = [
  { id: 'financial', label: 'Pagos' },
  { id: 'attendance', label: 'Asistencia' },
  { id: 'discipline', label: 'Salud y disciplina' },
  { id: 'documentation', label: 'Documentos' },
] as const

export const RULE_ACTIONS = [
  { id: 'block', label: 'Bloquea el acceso' },
  { id: 'warn', label: 'Muestra una advertencia' },
  { id: 'notify', label: 'Envía un aviso' },
] as const

export const RULE_SEVERITIES = [
  { id: 'high', label: 'Alta' },
  { id: 'medium', label: 'Media' },
  { id: 'low', label: 'Baja' },
] as const

export const labelOf = (options: readonly { id: string; label: string }[], id: string) =>
  options.find((o) => o.id === id)?.label ?? id

/**
 * Cuándo se cumple una regla. La condición no tiene un formato único: cada origen (alta del club,
 * importación por Excel y club de ejemplo) usa sus propias claves. Las que no se conocen no se muestran.
 */
export function ruleCondition(condition: unknown): string {
  const cond = (condition ?? {}) as Record<string, unknown>
  const number = (...keys: string[]): number | null => {
    const key = keys.find((k) => cond[k] !== undefined && cond[k] !== null && cond[k] !== '')
    const value = key ? Number(cond[key]) : NaN
    return Number.isFinite(value) ? value : null
  }
  const parts: string[] = []
  const add = (value: number | null, phrase: (n: number) => string) => {
    if (value !== null) parts.push(phrase(value))
  }
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const days = (n: number) => count(n, 'día', 'días')

  add(number('overdue_days', 'days_overdue'), (n) => `con más de ${days(n)} de atraso en el pago`)
  add(number('due_in_days'), (n) => `${days(n)} antes de que venza la cuota`)
  add(number('max_overdue_count'), (n) => `desde ${count(n, 'cuota vencida', 'cuotas vencidas')}`)
  add(number('max_overdue_months'), (n) => `desde ${count(n, 'mes', 'meses')} de deuda`)
  add(number('grace_days'), (n) => `tras ${days(n)} de gracia`)

  const period = number('period_days', 'window_days')
  add(number('attendance_rate_below', 'attendance_rate', 'min_attendance_pct', 'min_percentage'), (n) =>
    `con menos de ${n} % de asistencia${period === null ? '' : ` en ${days(period)}`}`)
  add(number('min_sessions'), (n) => `con menos de ${count(n, 'clase', 'clases')}`)
  add(number('max_absences'), (n) => `con más de ${count(n, 'inasistencia', 'inasistencias')}`)
  add(number('max_absent_days', 'absence_days'), (n) => `con más de ${days(n)} sin asistir`)

  add(number('days_before_expiry', 'expiry_days'), (n) => `${days(n)} antes de que venza un documento`)
  add(number('threshold'), (n) => `con un umbral de ${n}`)
  if (cond.health_status === 'injured') parts.push('a quien tiene una lesión')
  if (cond.health_status === 'observation') parts.push('a quien está en observación médica')

  return parts.join(' y ')
}

/** Lo que hace la regla: la explicación que escribió el club o, si no hay, la acción y su condición. */
export function ruleSummary(rule: { description?: string | null; action: string; trigger_condition?: unknown }): string {
  return rule.description?.trim() || [labelOf(RULE_ACTIONS, rule.action), ruleCondition(rule.trigger_condition)].filter(Boolean).join(' ')
}
