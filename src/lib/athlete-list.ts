import type { AthleteFilters, AthleteSituation } from '@/components/athletes/filters'
import type { TransferPayment } from '@/components/payments/ValidateTransferDialog'
import { assertClubStaff, getClubId } from '@/lib/actions/club-context'
import { cleanupStaffOnlyAthletesForClub, syncAdminAthletesForClub } from '@/lib/admin-athlete-sync'
import {
  ageOn,
  ATHLETE_STATUS_LABELS,
  currentSubscription,
  dedupeAthletes,
  HEALTH_LABELS,
  isAbsent,
  lacksEmergencyContact,
  shownStatus,
  weeksInARow,
} from '@/lib/athlete-rules'
import { calendarDateInTimeZone } from '@/lib/attendance/clubCheckIn'
import { readRank } from '@/lib/belt-progression'
import { daysBetweenYmd, paidDay, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { dmy } from '@/lib/csv'
import { PAYMENT_METHOD_LABELS } from '@/lib/payment-methods'
import {
  ATHLETE_PAYMENT_STATUSES,
  awaitsValidation,
  deriveAthletePaymentStatus,
  unbilledOverdueSince,
  UNPAID_STATUSES,
  type AthletePaymentStatus,
} from '@/lib/payment-status'
import { personMatch } from '@/lib/person-search'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { one } from '@/lib/supabase/one'

type Plan = { name: string; price: number; billing_cycle: string }

type Subscription = {
  status: string
  plan_id: string | null
  created_at: string
  next_billing_date: string | null
  billing_anchor_day: number | null
  plans: unknown
}

type Payment = {
  id: string
  concept: string
  status: string
  amount: number
  due_date: string
  period_start: string | null
  paid_at: string | null
  payment_method: string | null
  notes: string | null
  plan_id: string | null
}

/** Lo que necesita `describeAthlete`; las relaciones, tal como las entrega Supabase. */
export type AthleteRow = {
  id: string
  user_id: string | null
  name: string
  email: string | null
  phone: string | null
  document_number: string | null
  photo_url: string | null
  status: string
  archived_at: string | null
  health_status: string
  category_id: string | null
  birth_date: string | null
  created_at: string
  emergency_contact: string | null
  emergency_phone: string | null
  technical_meta: unknown
  subscriptions: Subscription[]
  payments: Payment[]
  /** De la más reciente a la más antigua. */
  attendance: { checked_in_at: string }[]
  documents: { status: string; expiry_date: string | null }[]
}

const COLUMNS = `
  id, user_id, name, email, phone, document_number, photo_url, status, archived_at, health_status, category_id, birth_date,
  created_at, emergency_contact, emergency_phone, technical_meta,
  subscriptions(status, plan_id, created_at, next_billing_date, billing_anchor_day, plans(name, price, billing_cycle)),
  payments(id, concept, status, amount, due_date, period_start, paid_at, payment_method, notes, plan_id),
  attendance(checked_in_at),
  documents(status, expiry_date)
`

/** Lo que muestra cada fila de la lista de alumnos. */
export type AthleteListItem = ReturnType<typeof describeAthlete>

/** Plan, deuda y estado de pago de una persona. También arma el encabezado de su ficha. */
export function describeAthlete(row: AthleteRow, today: string, timeZone: string) {
  const subscription = currentSubscription(row.subscriptions)
  const plan = one<Plan>(subscription?.plans)
  const active = subscription?.status === 'active' ? subscription : null
  const unpaid = row.payments.filter((p) => UNPAID_STATUSES.includes(p.status))
  const overdue = unpaid.filter((p) => p.status === 'overdue')
  const lastPaid = row.payments.reduce<Payment | null>(
    (last, p) => (p.status === 'paid' && p.paid_at && (!last || p.paid_at > last.paid_at!) ? p : last), null)

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    photoUrl: row.photo_url,
    status: shownStatus(row),
    health: row.health_status,
    categoryId: row.category_id,
    age: row.birth_date ? ageOn(row.birth_date, today) : null,
    /** Cinturón y grados, tal como se usan en jiu-jitsu. */
    rank: readRank(row.technical_meta as Record<string, unknown> | null),
    planName: plan?.name ?? null,
    subscriptionStatus: subscription?.status ?? null,
    billingDay: active?.billing_anchor_day ?? null,
    nextBilling: active?.next_billing_date ?? null,
    /** El día de su último pago. */
    lastPaidOn: lastPaid && paidDay(lastPaid.paid_at!, timeZone),
    lastPaidMethod: lastPaid?.payment_method ?? null,
    payStatus: deriveAthletePaymentStatus(row, today),
    /** Lo vencido, más la cuota que ya debió emitirse. Se suma una sola: no se inventan meses. */
    debt: overdue.reduce((sum, p) => sum + Number(p.amount), 0) + (unbilledOverdueSince(row, today) ? Number(plan?.price ?? 0) : 0),
    /** Cuándo vence lo próximo que tiene que pagar. */
    dueOn: unpaid.map((p) => p.due_date).sort()[0] ?? active?.next_billing_date ?? null,
    transfer: pendingTransfer(row, plan),
  }
}

/** La transferencia que avisó y el club todavía no revisa. */
function pendingTransfer(row: AthleteRow, currentPlan: Plan | null): TransferPayment | null {
  const payment = row.payments.find(awaitsValidation)
  if (!payment) return null
  const { id, concept, amount, due_date, notes, period_start, plan_id } = payment
  const plan = one<Plan>(row.subscriptions.find((s) => plan_id && s.plan_id === plan_id)?.plans) ?? currentPlan
  return {
    id, concept, amount, due_date, notes, period_start,
    athlete_id: row.id,
    plans: plan && { name: plan.name, billing_cycle: plan.billing_cycle },
  }
}

type Entry = { row: AthleteRow; item: AthleteListItem }

const paidTotal = ({ row }: Entry) => row.payments.reduce((sum, p) => sum + (p.status === 'paid' ? Number(p.amount) : 0), 0)
const latest = (a: string | null | undefined, b: string | null | undefined) => (b ?? '').localeCompare(a ?? '')

const SORTS: Record<string, (a: Entry, b: Entry) => number> = {
  created_at: (a, b) => latest(a.row.created_at, b.row.created_at),
  last_attendance: (a, b) => latest(a.row.attendance[0]?.checked_in_at, b.row.attendance[0]?.checked_in_at),
  last_payment: (a, b) => latest(a.item.lastPaidOn, b.item.lastPaidOn),
  debt: (a, b) => b.item.debt - a.item.debt,
  paid: (a, b) => paidTotal(b) - paidTotal(a),
}

/** Los alumnos que cumplen los filtros, salvo el de estado de pago: ese lo aplica quien llama. */
async function load(filters: AthleteFilters, attendanceNeeded = 1) {
  await assertClubStaff()
  const [clubId, timeZone] = await Promise.all([getClubId(), getClubTimeZone()])
  const supabase = createAdminClient()
  const today = todayYmd(timeZone)

  const minAttendance = Number(filters.minAtt) || 0
  // Quienes se dieron de baja solo aparecen si se piden.
  const archived = filters.status === 'archived'
  const read = () => fetchAllRows((from, to) => {
    const everyone = supabase.from('athletes').select(COLUMNS, { count: 'exact' }).eq('club_id', clubId)
    const query = archived ? everyone.not('archived_at', 'is', null) : everyone.is('archived_at', null)
    return (filters.search.trim() ? query.or(personMatch(filters.search)) : query)
      // La última asistencia basta; con un mínimo, tantas como para saber si lo alcanza.
      .order('checked_in_at', { referencedTable: 'attendance', ascending: false })
      .limit(Math.max(attendanceNeeded, minAttendance), { referencedTable: 'attendance' })
      .order('id')
      .range(from, to)
  }) as unknown as Promise<AthleteRow[]>

  // Quien administra y además entrena debe tener ficha; quien pasó a ser solo del equipo, no. Casi nunca hay algo que
  // corregir, así que se revisa mientras se lee la lista, y solo si algo cambió se vuelve a leer.
  const [listed, changes] = await Promise.all([
    read(),
    Promise.all([syncAdminAthletesForClub(clubId), cleanupStaffOnlyAthletesForClub(clubId)])
      .then(([added, removed]) => added + removed)
      .catch((err) => {
        console.error('[athlete-list] no se pudieron poner al día las fichas del equipo:', err)
        // Pudo alcanzar a corregir una parte.
        return 1
      }),
  ])
  const rows = changes ? await read() : listed

  const situations: Record<AthleteSituation, (row: AthleteRow) => boolean> = {
    absent: (row) => row.status === 'active' && isAbsent(row.attendance[0]?.checked_in_at, today, timeZone),
    documents: (row) => row.documents.some((d) => d.status === 'expired' || (d.expiry_date && d.expiry_date < today)),
    debt60: (row) => row.payments.some((p) => p.status === 'overdue' && daysBetweenYmd(p.due_date, today) > 60),
    emergency: (row) => row.status === 'active' && lacksEmergencyContact(row),
  }
  const situation = situations[filters.only as AthleteSituation]
  const inRange = (value: number | null, min: string, max: string) =>
    (!min && !max) || (value !== null && (!min || value >= Number(min)) && (!max || value <= Number(max)))

  // De una persona que se dio de baja más de una vez, el historial puede estar en cualquiera de sus fichas.
  const entries = (archived ? rows : dedupeAthletes(rows))
    .map((row) => ({ row, item: describeAthlete(row, today, timeZone) }))
    .filter(({ row, item }) => {
      const subscription = currentSubscription(row.subscriptions)
      return (!situation || situation(row))
        && (!filters.status || item.status === filters.status)
        && (!filters.health || row.health_status === filters.health)
        && (!filters.categoryId || row.category_id === filters.categoryId)
        && (!filters.subStatus || subscription?.status === filters.subStatus)
        // Un plan terminado solo cuenta si se piden, justamente, los terminados.
        && (!filters.planId || (subscription?.plan_id === filters.planId && (!!filters.subStatus || ['active', 'paused'].includes(subscription.status))))
        && inRange(item.age, filters.ageMin, filters.ageMax)
        && inRange(item.debt, filters.debtMin, filters.debtMax)
        && row.attendance.length >= minAttendance
    })
    .sort((a, b) => SORTS[filters.sort]?.(a, b) || a.item.name.localeCompare(b.item.name, 'es'))

  return { entries, today, timeZone }
}

const withStatus = (entries: Entry[], payStatus: string) =>
  payStatus ? entries.filter(({ item }) => item.payStatus === payStatus) : entries

/** La lista de alumnos, y cuántos hay en cada estado de pago con el resto de los filtros puestos. */
export async function getAthleteList(filters: AthleteFilters) {
  const { entries, today, timeZone } = await load(filters)
  const counts = Object.fromEntries(
    ATHLETE_PAYMENT_STATUSES.map((status) => [status, withStatus(entries, status).length]),
  ) as Record<AthletePaymentStatus, number>
  return { athletes: withStatus(entries, filters.payStatus).map(({ item }) => item), counts, total: entries.length, today, timeZone }
}

const SHEET_HEADERS = [
  'Nombre', 'Correo', 'Teléfono', 'RUT o documento', 'Estado', 'Salud', 'Plan', 'Último medio de pago',
  'Asistencias', 'Semanas seguidas', 'Edad', 'Nacimiento', 'Ingreso',
]

/** Los mismos alumnos de la lista, como filas de una planilla. */
export async function getAthleteSheet(filters: AthleteFilters): Promise<(string | number)[][]> {
  // Aquí sí hacen falta todas las asistencias: se cuentan. PostgREST no entrega más de 1.000 por alumno.
  const { entries, today, timeZone } = await load(filters, 1000)
  const rows = withStatus(entries, filters.payStatus).map(({ row, item }) => [
    row.name,
    row.email ?? '',
    row.phone ?? '',
    row.document_number ?? '',
    ATHLETE_STATUS_LABELS[item.status] ?? item.status,
    HEALTH_LABELS[row.health_status] ?? row.health_status,
    item.subscriptionStatus === 'active' ? item.planName ?? '' : '',
    PAYMENT_METHOD_LABELS[item.lastPaidMethod ?? ''] ?? item.lastPaidMethod ?? '',
    row.attendance.length,
    weeksInARow(row.attendance.map((a) => calendarDateInTimeZone(new Date(a.checked_in_at), timeZone)), today),
    item.age ?? '',
    dmy(row.birth_date),
    dmy(calendarDateInTimeZone(new Date(row.created_at), timeZone)),
  ])
  return [SHEET_HEADERS, ...rows]
}
