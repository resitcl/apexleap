import { monthBounds, unissuedCharge, type ExportPaymentRow, type ExportSubscriptionRow } from '@/lib/athlete-payment-export'
import { paidDay } from '@/lib/billing-utils'
import { methodLabel, normalizeText, unissuedRowId } from '@/lib/payment-import-format'
import { planInstallmentConcept } from '@/lib/payment-import'
import { awaitsValidation, isGatewayPayment, UNPAID_STATUSES } from '@/lib/payment-status'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'
import { one } from '@/lib/supabase/one'
import type { McpClub } from './clubs'

type Payment = ExportPaymentRow & { id: string; due_date: string; period_end: string | null; is_waived: boolean | null }
type Subscription = ExportSubscriptionRow & { id: string; plan_id: string | null }

export interface Person {
  id: string
  name: string
  /** Solo para saber si se le puede escribir: nunca sale en una respuesta. */
  email: string | null
  status: string
  notes: string | null
  created_at: string
  subscriptions: Subscription[]
  payments: Payment[]
}

// Sin RUT, teléfono, fecha de nacimiento, estado de salud ni lesiones: no hacen falta para cobrar, y lo que se lee aquí
// llega a Claude.
const COLUMNS =
  'id, name, email, status, notes, created_at, ' +
  'subscriptions(id, plan_id, status, next_billing_date, plans(name, price, billing_cycle)), ' +
  'payments(id, plan_id, status, amount, due_date, period_start, period_end, paid_at, payment_method, notes, concept, is_waived, updated_at)'

/** Todas las personas de la academia, menos las dadas de baja. */
export async function getPeople(club: McpClub): Promise<Person[]> {
  const supabase = createAdminClient()
  const rows = (await fetchAllRows((from, to) =>
    supabase
      .from('athletes')
      .select(COLUMNS, { count: 'exact' })
      .eq('club_id', club.id)
      .is('archived_at', null)
      .order('id')
      .range(from, to),
  )) as unknown as Person[]
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

/**
 * A quién se refiere un nombre. `similar` es para preguntar, no para elegir: comparte solo una parte del nombre, o lo
 * buscado sale en sus notas (ahí se suele anotar el apodo).
 */
export function searchPeople(people: Person[], text: string): { matches: Person[]; similar: Person[] } {
  const words = normalizeText(text).split(' ').filter(Boolean)
  if (words.length === 0) return { matches: [], similar: [] }
  const matches = people.filter(({ name }) => words.every((word) => normalizeText(name).includes(word)))
  if (matches.length > 0) return { matches, similar: [] }

  const parts = words.filter((word) => word.length > 2)
  const similar = people.filter(({ name, notes }) => {
    const [inName, inNotes] = [normalizeText(name), normalizeText(notes ?? '')]
    return parts.some((word) => inName.includes(word)) || (parts.length > 0 && parts.every((word) => inNotes.includes(word)))
  })
  return { matches, similar }
}

const STATUS_LABELS: Record<string, string> = { active: 'activo', suspended: 'en pausa', inactive: 'inactivo' }
export const statusLabel = (person: Person) => STATUS_LABELS[person.status] ?? person.status

export const money = (value: number | string | null | undefined) => Math.round(Number(value ?? 0))

/** Una cuota que falta pagar, esté emitida o no. */
export interface Charge {
  /** El id del pago o, si no se ha emitido, el mismo «PROG-…» del Excel de estado de pagos. */
  id: string
  concept: string
  due: string
  amount: number
  issued: boolean
  /** Avisó que transfirió y la academia no lo ha revisado: no es deuda. */
  announced: boolean
  /** La está cobrando una pasarela: se confirma sola. */
  online: boolean
}

/** Lo que debe, de lo más antiguo a lo más nuevo, con la cuota que ya le toca aunque nadie la haya emitido. */
export function getCharges(person: Person, today: string): Charge[] {
  const charges = person.payments
    .filter(({ status }) => UNPAID_STATUSES.includes(status))
    .map((payment) => ({
      from: (payment.period_start ?? payment.due_date).slice(0, 10),
      charge: {
        id: payment.id,
        concept: payment.concept?.trim() || 'Cuota',
        due: payment.due_date.slice(0, 10),
        amount: money(payment.amount),
        issued: true,
        announced: awaitsValidation(payment),
        online: isGatewayPayment(payment),
      },
    }))

  const unissued = unissuedCharge(person, today)
  if (unissued?.subscriptionId) charges.push({ from: unissued.date, charge: unissuedAs(unissued.subscriptionId, unissued) })

  return charges
    .sort((a, b) => a.from.localeCompare(b.from) || a.charge.due.localeCompare(b.charge.due))
    .map(({ charge }) => charge)
}

function unissuedAs(subscriptionId: string, { date, amount, planName }: { date: string; amount: number; planName: string | null }): Charge {
  return {
    id: unissuedRowId(subscriptionId, date),
    concept: planInstallmentConcept(planName, date),
    due: date,
    amount: money(amount),
    issued: false,
    announced: false,
    online: false,
  }
}

/** La próxima cuota de quien está al día, por si la paga por adelantado. */
export function getNextCharge(person: Person, today: string): Charge | null {
  const active = person.subscriptions.find(({ status }) => status === 'active')
  const plan = one<{ name: string | null; price: number | string | null }>(active?.plans)
  const date = active?.next_billing_date?.slice(0, 10)
  if (!active || !date || !(money(plan?.price) > 0) || date <= monthBounds(today).end) return null
  const billed = person.payments.some((p) => ['paid', ...UNPAID_STATUSES].includes(p.status) && (p.period_start ?? p.due_date).slice(0, 10) === date)
  return billed ? null : unissuedAs(active.id, { date, amount: money(plan?.price), planName: plan?.name ?? null })
}

export function getDebt(person: Person, today: string) {
  const sum = (charges: Charge[]) => charges.reduce((total, { amount }) => total + amount, 0)
  const charges = getCharges(person, today)
  const owed = charges.filter(({ announced }) => !announced)
  return {
    vencido: sum(owed.filter(({ due }) => due < today)),
    por_vencer: sum(owed.filter(({ due }) => due >= today)),
    por_validar: sum(charges.filter(({ announced }) => announced)),
  }
}

// ── Lo que sale hacia Claude ──

export function describeCharge(charge: Charge, today: string) {
  return {
    cuota_id: charge.id,
    concepto: charge.concept,
    vence: charge.due,
    monto: charge.amount,
    estado: charge.announced ? 'avisó que transfirió, falta validarlo' : charge.due < today ? 'vencida' : 'por vencer',
    ...(!charge.issued && { sin_emitir: true }),
    ...(charge.online && { pago_en_linea_en_curso: true }),
  }
}

export function describePerson(person: Person, today: string) {
  const current = person.subscriptions.find(({ status }) => status === 'active') ?? person.subscriptions.find(({ status }) => status === 'paused')
  const plan = one<{ name: string | null; price: number | string | null }>(current?.plans)
  return {
    alumno_id: person.id,
    nombre: person.name,
    estado: statusLabel(person),
    plan: plan ? { nombre: plan.name, precio: money(plan.price) } : null,
    ...getDebt(person, today),
  }
}

const HISTORY = 12

export function describePersonInFull(person: Person, { today, timeZone }: McpClub) {
  const next = getNextCharge(person, today)
  return {
    ...describePerson(person, today),
    ficha_desde: paidDay(person.created_at, timeZone),
    notas: person.notes?.trim() || null,
    cuotas_por_pagar: getCharges(person, today).map((charge) => describeCharge(charge, today)),
    proxima_cuota: next && { cuota_id: next.id, concepto: next.concept, vence: next.due, monto: next.amount },
    ultimas_cuotas: person.payments
      .filter(({ status, is_waived }) => status === 'paid' || is_waived)
      .sort((a, b) => b.due_date.localeCompare(a.due_date))
      .slice(0, HISTORY)
      .map((payment) => ({
        cuota_id: payment.id,
        concepto: payment.concept,
        monto: money(payment.amount),
        ...(payment.is_waived
          ? { condonada: true }
          : { pagada: payment.paid_at && paidDay(payment.paid_at, timeZone), medio: methodLabel(payment.payment_method) }),
      })),
  }
}
