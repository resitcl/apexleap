/**
 * Billing Utilities
 * Handles period calculations, catch-up payments, and billing logic
 */

export type BillingCycle = 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'single'

export type BillingPolicy = 'accumulate' | 'suspend'

/**
 * Política de cuotas impagas del club (clubs.settings.payment_settings.billing_policy).
 * - 'suspend' (default): NO acumula. Tras la cuota impaga se deja de facturar y la suscripción
 *   vence; el alumno paga el mes actual para volver.
 * - 'accumulate': la deuda mensual se sigue generando mes a mes hasta pagar o cancelar.
 * No afecta el bloqueo de acceso (un moroso queda bloqueado en cualquier política).
 */
export function getBillingPolicyFromSettings(
  settings: Record<string, unknown> | null | undefined,
): BillingPolicy {
  const ps = (settings?.payment_settings ?? null) as { billing_policy?: unknown } | null
  return ps?.billing_policy === 'accumulate' ? 'accumulate' : 'suspend'
}

/** ¿El club activó los recordatorios de pago por correo? (default: desactivado / opt-in). */
export function getRemindersEnabledFromSettings(
  settings: Record<string, unknown> | null | undefined,
): boolean {
  const ps = (settings?.payment_settings ?? null) as { reminders_enabled?: unknown } | null
  return ps?.reminders_enabled === true
}

export const CYCLE_MONTHS: Record<BillingCycle, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
  single: 0,
}

export const CYCLE_LABELS: Record<BillingCycle, string> = {
  monthly: 'Mensual',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
  single: 'Único',
}

/** Unidad del precio, para textos del tipo "$120.000 / trimestre". */
export const CYCLE_UNITS: Record<BillingCycle, string> = {
  monthly: 'mes',
  quarterly: 'trimestre',
  semiannual: 'semestre',
  annual: 'año',
  single: 'pago único',
}

export function cycleUnit(cycle: string | null | undefined): string {
  return CYCLE_UNITS[cycle as BillingCycle] ?? ''
}

/**
 * Cuánto aporta un plan al ingreso recurrente de un mes: un trimestral de $120.000 son $40.000.
 * El pago único no se repite, así que no aporta.
 */
export function monthlyEquivalent(price: number | string | null | undefined, cycle: string | null | undefined): number {
  const months = CYCLE_MONTHS[cycle as BillingCycle] ?? 1
  return months > 0 ? Number(price ?? 0) / months : 0
}

/** Parsea YYYY-MM-DD sin desfase de timezone (mediodía local). */
export function parseYmd(ymd: string): Date {
  return new Date(`${ymd.slice(0, 10)}T12:00:00`)
}

/** Zona por defecto: la de los clubes chilenos (mismo default que la columna `clubs.timezone`). */
export const DEFAULT_TIME_ZONE = 'America/Santiago'

const zonedFormatters = new Map<string, Intl.DateTimeFormat>()

function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = zonedFormatters.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    zonedFormatters.set(timeZone, fmt)
  }
  return fmt
}

/** Año, mes, día y hora que marca el reloj de la zona en el instante `at`. */
function wallClock(timeZone: string | null | undefined, at: Date) {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = zonedFormatter(timeZone || DEFAULT_TIME_ZONE).formatToParts(at)
  } catch {
    // Zona inválida en la configuración del club: mejor la de Chile que fallar.
    parts = zonedFormatter(DEFAULT_TIME_ZONE).formatToParts(at)
  }
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return {
    year: get('year'), month: get('month'), day: get('day'),
    hour: get('hour'), minute: get('minute'), second: get('second'),
  }
}

/**
 * "Ahora" (o el instante `at`) expresado como RELOJ DE PARED de la zona del club.
 *
 * El servidor corre en UTC. Entre las 20–21 h y la medianoche de Chile en UTC ya es "mañana", así
 * que todo lo que sacaba la fecha con `new Date()` salía corrido un día: el día de cobro de una
 * inscripción hecha de noche, las fechas por defecto de los formularios y el mes en curso de los
 * tableros el último día del mes.
 *
 * El Date devuelto tiene sus campos LOCALES (`getFullYear`, `getDate`, `getHours`…) iguales a la
 * hora de la zona pedida, que es lo que usa toda la aritmética de calendario de este archivo.
 * NO es el instante real: nunca guardar su `toISOString()` como timestamp (para eso, `new Date()`).
 */
export function nowInTimeZone(timeZone?: string | null, at: Date = new Date()): Date {
  const w = wallClock(timeZone, at)
  return new Date(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)
}

/** Fecha de hoy (YYYY-MM-DD) en la zona del club; por defecto, la de Chile. */
export function todayYmd(timeZone?: string | null): string {
  return ymdFromDate(nowInTimeZone(timeZone))
}

const DAY_MS = 86_400_000

/**
 * Instante real en que empieza el día `ymd` en la zona del club, para filtrar columnas con hora
 * (`checked_in_at`, `paid_at`). Con `setHours(0, 0, 0, 0)` el corte caía en la medianoche del
 * servidor (UTC), o sea a las 20–21 h de Chile, en plena clase de la tarde.
 */
export function startOfDayInTimeZone(ymd: string, timeZone?: string | null): Date {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  const midnight = Date.UTC(y, m - 1, d)
  const wallAsUtc = (t: number) => {
    const w = wallClock(timeZone, new Date(t))
    return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)
  }
  // Chile cambia la hora justo a medianoche: se prueba con el desfase de antes y el de después, y
  // vale el primer instante que ya cae en el día pedido.
  const candidates = [midnight - DAY_MS, midnight + DAY_MS]
    .map((t) => midnight - (wallAsUtc(t) - t))
    .sort((a, b) => a - b)
  const start = candidates.find((t) => wallAsUtc(t) >= midnight) ?? candidates[candidates.length - 1]
  return new Date(start)
}

/** Suma días a un YYYY-MM-DD. */
export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Días de calendario entre dos fechas AAAA-MM-DD; negativo si `to` es anterior. */
export function daysBetweenYmd(from: string, to: string): number {
  return Math.round((parseYmd(to).getTime() - parseYmd(from).getTime()) / 86_400_000)
}

/** Límites de uno o más días del club, listos para `.gte(start)` y `.lt(end)`. */
export function dayRangeInTimeZone(fromYmd: string, toYmd: string, timeZone?: string | null) {
  return {
    start: startOfDayInTimeZone(fromYmd, timeZone).toISOString(),
    end: startOfDayInTimeZone(addDaysYmd(toYmd, 1), timeZone).toISOString(),
  }
}

/** Muestra un instante con la hora del club; sin `timeZone`, el servidor lo escribe en UTC. */
export function formatInClubZone(
  iso: string | Date,
  options: Intl.DateTimeFormatOptions,
  timeZone?: string | null,
): string {
  const at = new Date(iso)
  // La hora, siempre de 24: «14:30» y no «02:30 p. m.».
  const format: Intl.DateTimeFormatOptions = { hourCycle: 'h23', ...options }
  try {
    return at.toLocaleString('es-CL', { ...format, timeZone: timeZone || DEFAULT_TIME_ZONE })
  } catch {
    return at.toLocaleString('es-CL', { ...format, timeZone: DEFAULT_TIME_ZONE })
  }
}

/** Convierte Date a YYYY-MM-DD en hora local. */
export function ymdFromDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Día (YYYY-MM-DD) en que se pagó, en la zona del club. Hasta noviembre de 2026 los pagos a mano se guardaban a la
 * medianoche UTC del día elegido: esos se leen tal cual, porque en Chile serían el día anterior.
 */
export function paidDay(paidAt: string, timeZone?: string | null): string {
  const at = new Date(paidAt)
  return at.getTime() % DAY_MS === 0 ? at.toISOString().slice(0, 10) : ymdFromDate(nowInTimeZone(timeZone, at))
}

/** Suma meses evitando desbordamiento de setMonth (p.ej. 31 ene + 1 mes → 28/29 feb). */
export function addMonthsClamped(date: Date, months: number): Date {
  const d = new Date(date)
  const targetDay = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(targetDay, lastDay))
  return d
}

/**
 * Calculate the end date of a billing period given start date and cycle.
 */
export function calculatePeriodEnd(startDate: Date, cycle: BillingCycle): Date | null {
  if (cycle === 'single') return null

  const endDate = addMonthsClamped(startDate, CYCLE_MONTHS[cycle])
  endDate.setDate(endDate.getDate() - 1)
  return endDate
}

/**
 * Calculate the next period start date.
 */
export function calculateNextPeriodStart(currentStart: Date, cycle: BillingCycle): Date | null {
  if (cycle === 'single') return null
  return addMonthsClamped(currentStart, CYCLE_MONTHS[cycle])
}

/** Normaliza YYYY-MM-DD desde string DB o input date. */
function normYmd(s: string | null | undefined): string | null {
  if (!s || s.length < 10) return null
  return s.slice(0, 10)
}

/**
 * Fechas de suscripción al activar un pago.
 *
 * REGLA: el día de cobro (ancla) manda; la fecha en que se pagó NUNCA lo mueve. Si un alumno
 * cobra los 4 y paga atrasado el 10, su próximo cobro sigue siendo el 4 del mes siguiente.
 *
 * Prioridad para resolver el período:
 *   1. `periodStart` de la cuota (lo normal: lo fija el cron o el checkout).
 *   2. `billingAnchorDay` de la suscripción, alineado con `paidAt`.
 *   3. `paidAt` (último recurso: alumno sin ancla ni período, p. ej. su primer pago).
 */
export function subscriptionPeriodFieldsForPlan(
  cycle: BillingCycle,
  opts: {
    periodStart?: string | null
    periodEnd?: string | null
    paidAt: Date
    /** `subscriptions.billing_anchor_day` vigente, si el alumno ya tenía una suscripción. */
    billingAnchorDay?: number | null
    /** `subscriptions.current_period_start`, para alinear ciclos no mensuales. */
    referencePeriodStart?: string | null
  },
): {
  startStr: string
  endStr: string | null
  nextBillingStr: string | null
  billingAnchorDay: number
} {
  const ps = normYmd(opts.periodStart)
  const pe = normYmd(opts.periodEnd)

  let anchor: Date
  let startStr: string
  let fallbackEnd: Date | null = null

  if (ps) {
    anchor = parseYmd(ps)
    startStr = ps
  } else if (opts.billingAnchorDay && cycle !== 'single') {
    // Sin período en la cuota, reconstruimos el que corresponde al ancla del alumno en lugar
    // de anclar al día en que pagó (que es justamente lo que producía el corrimiento).
    const ref = normYmd(opts.referencePeriodStart)
    const derived = calculatePeriodStartForPayment(
      Math.max(1, Math.min(28, opts.billingAnchorDay)),
      opts.paidAt,
      cycle,
      ref ? parseYmd(ref) : null,
    )
    anchor = derived.periodStart
    startStr = ymdFromDate(derived.periodStart)
    fallbackEnd = derived.periodEnd
  } else {
    anchor = opts.paidAt
    startStr = ymdFromDate(opts.paidAt)
  }

  let endStr: string | null
  if (pe) endStr = pe
  else {
    const end = fallbackEnd ?? calculatePeriodEnd(anchor, cycle)
    endStr = end ? ymdFromDate(end) : null
  }

  const nextStart = calculateNextPeriodStart(anchor, cycle)
  const nextBillingStr = nextStart ? ymdFromDate(nextStart) : null
  const billingAnchorDay = getBillingAnchorDay(anchor)

  return { startStr, endStr, nextBillingStr, billingAnchorDay }
}

/**
 * Get the billing anchor day (day of month when billing should occur).
 */
export function getBillingAnchorDay(startDate: Date): number {
  return Math.min(startDate.getDate(), 28)
}

/** Extrae el día del mes desde YYYY-MM-DD sin desfase UTC. */
export function dayOfMonthFromYmd(ymd: string): number {
  return parseYmd(ymd).getDate()
}

/**
 * Calculate what the period start should be for a payment.
 * For non-monthly cycles, aligns to the real billing cycle using referencePeriodStart.
 */
export function calculatePeriodStartForPayment(
  billingAnchorDay: number,
  paymentDate: Date,
  cycle: BillingCycle,
  referencePeriodStart?: Date | null,
): { periodStart: Date; periodEnd: Date | null; isLate: boolean } {
  if (cycle === 'single') {
    return { periodStart: paymentDate, periodEnd: null, isLate: false }
  }

  if (referencePeriodStart) {
    let periodStart = new Date(
      referencePeriodStart.getFullYear(),
      referencePeriodStart.getMonth(),
      billingAnchorDay,
    )

    if (periodStart > paymentDate) {
      let prev = periodStart
      for (let i = 0; i < 120 && prev > paymentDate; i++) {
        const back = addMonthsClamped(prev, -CYCLE_MONTHS[cycle])
        if (back.getTime() >= prev.getTime()) break
        prev = back
      }
      periodStart = prev
    } else {
      let next = calculateNextPeriodStart(periodStart, cycle)
      while (next && next <= paymentDate) {
        periodStart = next
        next = calculateNextPeriodStart(periodStart, cycle)
      }
    }

    const periodEnd = calculatePeriodEnd(periodStart, cycle)
    return { periodStart, periodEnd, isLate: paymentDate > periodStart }
  }

  const year = paymentDate.getFullYear()
  const month = paymentDate.getMonth()
  const currentDay = paymentDate.getDate()

  let periodStart: Date
  if (currentDay >= billingAnchorDay) {
    periodStart = new Date(year, month, billingAnchorDay)
  } else {
    periodStart = new Date(year, month - 1, billingAnchorDay)
  }

  if (cycle !== 'monthly') {
    let next = calculateNextPeriodStart(periodStart, cycle)
    while (next && next <= paymentDate) {
      periodStart = next
      next = calculateNextPeriodStart(periodStart, cycle)
    }
    if (paymentDate < periodStart) {
      periodStart = addMonthsClamped(periodStart, -CYCLE_MONTHS[cycle])
    }
  }

  const periodEnd = calculatePeriodEnd(periodStart, cycle)
  const isLate = paymentDate > periodStart
  return { periodStart, periodEnd, isLate }
}

/**
 * Generate all overdue periods between last paid period and current date.
 */
export function generateOverduePeriods(
  lastPaidPeriodEnd: Date | null,
  billingAnchorDay: number,
  cycle: BillingCycle,
  currentDate: Date = new Date(),
): Array<{ periodStart: Date; periodEnd: Date; dueDate: Date }> {
  if (cycle === 'single') return []

  const periods: Array<{ periodStart: Date; periodEnd: Date; dueDate: Date }> = []

  let nextPeriodStart: Date
  if (lastPaidPeriodEnd) {
    nextPeriodStart = new Date(lastPaidPeriodEnd)
    nextPeriodStart.setDate(nextPeriodStart.getDate() + 1)
  } else {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    nextPeriodStart = new Date(year, month, billingAnchorDay)

    if (currentDate.getDate() < billingAnchorDay) {
      nextPeriodStart = addMonthsClamped(nextPeriodStart, -CYCLE_MONTHS[cycle])
    }
  }

  while (nextPeriodStart <= currentDate) {
    const periodEnd = calculatePeriodEnd(nextPeriodStart, cycle)
    if (!periodEnd) break

    periods.push({
      periodStart: new Date(nextPeriodStart),
      periodEnd: new Date(periodEnd),
      dueDate: new Date(nextPeriodStart),
    })

    const advanced = calculateNextPeriodStart(nextPeriodStart, cycle)
    if (!advanced) break
    nextPeriodStart = advanced
  }

  return periods
}

export function formatPeriod(start: Date, end: Date | null, locale = 'es-CL'): string {
  const startStr = start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  if (!end) return `Desde ${startStr}`
  const endStr = end.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  return `${startStr} - ${endStr}`
}

export function formatPeriodFull(start: Date, end: Date | null, locale = 'es-CL'): string {
  const startStr = start.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  if (!end) return `Desde ${startStr}`
  const endStr = end.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  return `${startStr} al ${endStr}`
}

export function isDateInPeriod(date: Date, periodStart: Date, periodEnd: Date | null): boolean {
  if (!periodEnd) return date >= periodStart
  return date >= periodStart && date <= periodEnd
}

export function daysRemainingInPeriod(periodEnd: Date | null, currentDate: Date = new Date()): number | null {
  if (!periodEnd) return null
  const diffTime = periodEnd.getTime() - currentDate.getTime()
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
}

export function isExpiringWithinDays(periodEnd: Date | null, days: number, currentDate: Date = new Date()): boolean {
  const remaining = daysRemainingInPeriod(periodEnd, currentDate)
  return remaining !== null && remaining >= 0 && remaining <= days
}

export function determineSubscriptionStatus(
  lastPaidPeriodEnd: Date | null,
  currentDate: Date = new Date(),
): 'active' | 'grace_period' | 'expired' | 'never_paid' {
  if (!lastPaidPeriodEnd) return 'never_paid'

  const daysAfterExpiry = Math.ceil(
    (currentDate.getTime() - lastPaidPeriodEnd.getTime()) / (1000 * 60 * 60 * 24),
  )

  if (daysAfterExpiry <= 0) return 'active'
  if (daysAfterExpiry <= 3) return 'grace_period'
  return 'expired'
}

export function calculateCatchUpAmount(
  periodsCount: number,
  pricePerPeriod: number,
  discount: number = 0,
): { subtotal: number; discount: number; total: number } {
  const subtotal = periodsCount * pricePerPeriod
  const discountAmount = subtotal * (discount / 100)
  const total = subtotal - discountAmount

  return { subtotal, discount: discountAmount, total }
}
