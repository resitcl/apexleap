import { createHash } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { paidDay } from '@/lib/billing-utils'
import { setMembership } from '@/lib/membership-status'
import type { ImportOp } from '@/lib/payment-import'
import { applyPaymentImport } from '@/lib/payment-import-apply'
import { formatClp, formatYmd, isGatewayMethod, methodLabel, normalizeText, parseRowId, type ManualMethod } from '@/lib/payment-import-format'
import { isGatewayPayment } from '@/lib/payment-status'
import { createAdminClient } from '@/lib/supabase/admin'
import { one } from '@/lib/supabase/one'
import type { McpClub } from './clubs'
import { describePerson, getCharges, getNextCharge, getPeople, money, statusLabel, type Charge, type Person } from './people'

/**
 * Los cambios que se piden desde Claude, en dos pasos como la importación del Excel: primero se arma el resumen con una
 * huella de lo que se hará, y al confirmar se vuelve a armar y se aplica solo si la huella es la misma. Entre un paso y
 * otro no se guarda nada.
 */

export const METHODS = { transferencia: 'transfer', efectivo: 'cash', tarjeta: 'card', manual: 'manual', otro: 'other' } as const satisfies Record<string, ManualMethod>
type Method = keyof typeof METHODS

export type ChangeRequest = { alumno_id: string } & (
  | { tipo: 'pagar'; cuota_id: string; monto?: number; fecha?: string; medio?: Method; nota?: string }
  | { tipo: 'corregir_pago'; cuota_id: string; monto?: number; fecha?: string; medio?: Method; nota?: string }
  | { tipo: 'condonar'; cuota_id: string; motivo: string }
  | { tipo: 'pausar'; motivo?: string }
  | { tipo: 'reactivar'; motivo?: string }
  | { tipo: 'anotar'; nota: string }
)

interface Planned {
  /** El lugar que ocupa en lo pedido, desde 1. */
  row: number
  person: Person
  /** Lo que se le muestra a la persona. */
  title: string
  details: string[]
  warnings: string[]
  op?: ImportOp
  status?: 'suspended' | 'active'
  note?: string
}

interface Plan {
  planned: Planned[]
  errors: string[]
  emails: string
  code: string
}

/** Lo que impide un cambio. Con uno solo no se aplica nada de lo pedido. */
class Refused extends Error {}

const oneLine = (text: string | undefined) => text?.replace(/\s+/g, ' ').trim() || null

function planOne(request: ChangeRequest, row: number, person: Person, all: ChangeRequest[], { today, timeZone }: McpClub): Planned {
  const mine = all.filter(({ alumno_id }) => alumno_id === request.alumno_id)
  const details: string[] = []
  const warnings: string[] = []
  const planned = { row, person, details, warnings }

  const checkDate = (date: string) => {
    if (date > today) throw new Refused(`la fecha de pago (${formatYmd(date)}) es posterior a hoy.`)
    return date
  }

  switch (request.tipo) {
    case 'pagar': {
      const { charge, planId, price } = findCharge(person, request.cuota_id, today, timeZone)
      const amount = request.monto ?? charge.amount
      const paidAt = checkDate(request.fecha ?? today)
      const existing = person.payments.find(({ id }) => id === charge.id)?.payment_method ?? null
      const method = request.medio ? METHODS[request.medio] : existing && !isGatewayMethod(existing) ? existing : 'manual'
      const note = oneLine(request.nota)

      details.push(`Pagado el ${formatYmd(paidAt)}${request.fecha ? '' : ' (hoy, porque no se indicó la fecha)'} · ${methodLabel(method)}`)
      if (amount !== charge.amount) {
        const [label, difference] = amount < charge.amount ? ['un descuento', charge.amount - amount] : ['un excedente', amount - charge.amount]
        details.push(`La cuota era de ${formatClp(charge.amount)}: queda pagada completa y se anota ${label} de ${formatClp(difference)}`)
      }
      if (charge.announced) details.push('Confirma la transferencia que avisó')
      if (note) details.push(`Nota en la cuota: «${note}»`)

      const older = getCharges(person, today).find(({ id }) => id !== charge.id)
      const alsoAsked = mine.some((other) => 'cuota_id' in other && other.cuota_id.toLowerCase() === older?.id.toLowerCase())
      if (older && !alsoAsked && older.due < charge.due) warnings.push(`Queda sin pagar una cuota anterior: ${older.concept}, ${formatClp(older.amount)}`)
      if (person.status !== 'active' && planId && !mine.some(({ tipo }) => tipo === 'pausar')) {
        warnings.push(`Está ${statusLabel(person)}: al registrar el pago vuelve a quedar activo y se le sigue cobrando. Para que siga en pausa, hay que pedir también «pausar»`)
      }

      const paid = { row, athleteId: person.id, paidAt, method, amount, note }
      const unissued = parseRowId(charge.id)
      return {
        ...planned,
        title: `Registrar pago de ${formatClp(amount)} · ${charge.concept}`,
        op:
          unissued.kind === 'unissued' && planId
            ? { ...paid, kind: 'payUnissued', subscriptionId: unissued.subscriptionId, planId, periodStart: charge.due, planPrice: price, concept: charge.concept }
            : { ...paid, kind: 'pay', paymentId: charge.id, planId, originalAmount: charge.amount, set: {} },
      }
    }

    case 'corregir_pago': {
      const payment = person.payments.find(({ id }) => id === request.cuota_id.toLowerCase())
      if (!payment) throw new Refused('ese pago no está en su ficha.')
      if (payment.status !== 'paid') throw new Refused('esa cuota no está pagada, así que no hay un pago que corregir.')
      if (isGatewayPayment(payment)) throw new Refused(`se pagó por ${methodLabel(payment.payment_method)}: su monto, fecha y medio no se modifican.`)

      const set: { amount?: number; paid_at?: string; payment_method?: string } = {}
      const [amount, paidAt] = [money(payment.amount), payment.paid_at ? paidDay(payment.paid_at, timeZone) : null]
      if (request.monto !== undefined && request.monto !== amount) {
        set.amount = request.monto
        details.push(`Monto: ${formatClp(amount)} → ${formatClp(request.monto)}`)
      }
      if (request.fecha && request.fecha !== paidAt) {
        set.paid_at = checkDate(request.fecha)
        details.push(`Fecha de pago: ${formatYmd(paidAt)} → ${formatYmd(request.fecha)}`)
      }
      if (request.medio && METHODS[request.medio] !== payment.payment_method) {
        set.payment_method = METHODS[request.medio]
        details.push(`Medio: ${methodLabel(payment.payment_method)} → ${methodLabel(set.payment_method)}`)
      }
      if (details.length === 0) throw new Refused('el pago ya está así: no hay nada que corregir.')
      const note = oneLine(request.nota)
      if (note) details.push(`Nota en la cuota: «${note}»`)
      return {
        ...planned,
        title: `Corregir pago · ${payment.concept?.trim() || 'Cuota'}`,
        op: { kind: 'correct', row, paymentId: payment.id, athleteId: person.id, set, note },
      }
    }

    case 'condonar': {
      const { charge, planId, price } = findCharge(person, request.cuota_id, today, timeZone)
      const reason = oneLine(request.motivo)
      if (!reason) throw new Refused('falta el motivo para condonar.')
      details.push(`Deja de deberla. Motivo: «${reason}»`)
      if (charge.announced) warnings.push('Avisó que transfirió esta cuota: si el dinero llegó, corresponde registrar el pago y no condonarla')
      const unissued = parseRowId(charge.id)
      return {
        ...planned,
        title: `Condonar ${formatClp(charge.amount)} · ${charge.concept}`,
        op:
          unissued.kind === 'unissued' && planId
            ? { kind: 'waiveUnissued', row, subscriptionId: unissued.subscriptionId, athleteId: person.id, planId, periodStart: charge.due, planPrice: price, concept: charge.concept, reason }
            : { kind: 'waive', row, paymentId: charge.id, athleteId: person.id, set: {}, reason },
      }
    }

    case 'pausar': {
      // Registrar un pago reactiva a quien está en pausa, así que en ese caso sí tiene sentido volver a pausar.
      const paysToo = mine.some(({ tipo }) => tipo === 'pagar')
      if (person.status === 'suspended' && !paysToo) throw new Refused('ya está en pausa.')
      if (person.status === 'inactive') throw new Refused('está inactivo, no tiene un plan que pausar.')
      const reason = oneLine(request.motivo)
      details.push('No se le emiten cuotas nuevas hasta reactivarlo')
      warnings.push('Hay que reactivarlo a mano: Apex no lo hace solo en una fecha')

      const handled = new Set(mine.flatMap((other) => ('cuota_id' in other ? [other.cuota_id.toLowerCase()] : [])))
      const left = getCharges(person, today).filter(({ id }) => !handled.has(id.toLowerCase()))
      const debt = left.filter(({ issued }) => issued).reduce((sum, { amount }) => sum + amount, 0)
      const unissued = left.find(({ issued }) => !issued)
      if (debt > 0) warnings.push(`Lo que ya debe (${formatClp(debt)}) se mantiene`)
      if (unissued) warnings.push(`${unissued.concept} (${formatClp(unissued.amount)}) todavía no se emitía: al pausar deja de contarse como deuda`)
      return { ...planned, title: `Pausar el plan${reason ? ` · ${reason}` : ''}`, status: 'suspended', note: noteLine(today, `En pausa${reason ? ` · ${reason}` : ''}`) }
    }

    case 'reactivar': {
      if (mine.some(({ tipo }) => tipo === 'pausar')) throw new Refused('se pidió pausarlo y reactivarlo a la vez.')
      if (person.status === 'active') throw new Refused('ya está activo.')
      if (person.status !== 'suspended') throw new Refused(`está ${statusLabel(person)}, no en pausa. Se reactiva desde el panel, asignándole un plan.`)
      const paused = one<{ name: string | null }>(person.subscriptions.find(({ status }) => status === 'paused')?.plans)
      if (paused) details.push(`Se reanuda «${paused.name ?? 'su plan'}» desde el período actual, sin cobrar el tiempo en pausa. Se le vuelve a cobrar en su próximo día de cobro`)
      else warnings.push('No tiene un plan en pausa: queda activo pero sin plan, y hay que asignárselo en el panel')
      const reason = oneLine(request.motivo)
      return { ...planned, title: `Reactivar${reason ? ` · ${reason}` : ''}`, status: 'active', note: noteLine(today, `Reactivado${reason ? ` · ${reason}` : ''}`) }
    }

    case 'anotar': {
      const text = oneLine(request.nota)
      if (!text) throw new Refused('la nota está vacía.')
      const note = noteLine(today, text)
      if (person.notes?.split('\n').includes(note)) throw new Refused('esa nota ya está en su ficha.')
      details.push('Se agrega a lo que ya dicen sus notas')
      return { ...planned, title: `Anotar en la ficha: «${text}»`, note }
    }
  }
}

const noteLine = (today: string, text: string) => `${formatYmd(today)}: ${text} (desde Claude)`

/** La cuota impaga que se quiere pagar o condonar, esté emitida o no. */
function findCharge(person: Person, chargeId: string, today: string, timeZone: string): { charge: Charge; planId: string | null; price: number } {
  const wanted = chargeId.toLowerCase()
  const next = getNextCharge(person, today)
  const charge = [...getCharges(person, today), ...(next ? [next] : [])].find(({ id }) => id.toLowerCase() === wanted)
  const payment = person.payments.find(({ id }) => id === wanted)

  if (!charge) {
    if (payment?.status === 'paid') throw new Refused(`esa cuota ya está pagada${payment.paid_at ? ` (${formatYmd(paidDay(payment.paid_at, timeZone))})` : ''}.`)
    if (payment) throw new Refused(`esa cuota está ${payment.is_waived ? 'condonada' : 'anulada'}.`)
    throw new Refused('esa cuota no está entre las que tiene por pagar. Vuelve a mirar su ficha.')
  }
  if (charge.online) throw new Refused('esa cuota tiene un pago en línea en curso: se confirma sola y no se cambia a mano.')
  if (payment) return { charge, planId: payment.plan_id ?? null, price: charge.amount }

  const id = parseRowId(charge.id)
  const planId = id.kind === 'unissued' ? person.subscriptions.find((s) => s.id === id.subscriptionId)?.plan_id : null
  if (!planId) throw new Refused('su plan ya no existe. Hay que asignarle uno en el panel.')
  return { charge, planId, price: charge.amount }
}

async function planChanges(club: McpClub, requests: ChangeRequest[], sendEmails: boolean): Promise<Plan> {
  const people = await getPeople(club)
  const byId = new Map(people.map((person) => [person.id, person]))
  const planned: Planned[] = []
  const errors: string[] = []
  const seen = new Set<string>()

  const asked = requests.map((request) => ({ ...request, alumno_id: request.alumno_id.toLowerCase() }))
  asked.forEach((request, index) => {
    const person = byId.get(request.alumno_id)
    if (!person) return errors.push(`Cambio ${index + 1}: no hay un alumno con ese id en ${club.name}, o está dado de baja.`)

    const key = 'cuota_id' in request ? request.cuota_id.toLowerCase() : `${person.id} ${request.tipo} ${request.tipo === 'anotar' ? oneLine(request.nota) : ''}`
    if (seen.has(key)) return errors.push(`${person.name}: el cambio ${index + 1} repite otro de la lista.`)
    seen.add(key)

    try {
      const change = planOne(request, index + 1, person, asked, club)
      const namesakes = people.filter(({ name }) => normalizeText(name) === normalizeText(person.name)).length
      if (namesakes > 1) change.warnings.push(`Hay ${namesakes} personas con este mismo nombre: conviene confirmar cuál es`)
      planned.push(change)
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      errors.push(`${person.name}: ${error.message}`)
    }
  })

  const changes = planned.map(({ person, op, status, note }) => ({ person: person.id, op, status, note }))
  const code = createHash('sha256').update(JSON.stringify([club.id, sendEmails, changes])).digest('hex').slice(0, 16)
  return { planned, errors, emails: describeEmails(planned, sendEmails), code }
}

function describeEmails(planned: Planned[], sendEmails: boolean): string {
  if (!sendEmails) return 'No se le envía ningún correo a nadie.'
  const people = planned.filter(({ op, status }) => status || op?.kind === 'payUnissued' || (op?.kind === 'pay' && op.planId)).map(({ person }) => person)
  const names = (withEmail: boolean) => [...new Set(people.filter(({ email }) => !!email?.trim() === withEmail).map(({ name }) => name))].join(', ')
  if (!names(true)) return 'No se envía ningún correo: estos cambios no llevan aviso o los alumnos no tienen correo.'
  return `Se les avisa por correo a: ${names(true)}.${names(false) ? ` No tienen correo: ${names(false)}.` : ''}`
}

const describePlan = ({ planned, emails }: Plan, club: McpClub) => ({
  academia: club.name,
  cambios: planned.map(({ row, person, title, details, warnings }) => ({
    numero: row,
    alumno: person.name,
    cambio: title,
    detalle: details,
    ...(warnings.length > 0 && { avisos: warnings }),
  })),
  correos: emails,
})

export async function previewChanges(club: McpClub, requests: ChangeRequest[], sendEmails: boolean) {
  const plan = await planChanges(club, requests, sendEmails)
  if (plan.errors.length > 0) {
    return { listo: false, problemas: plan.errors, que_hacer: 'No se guardó nada. Resuelve esto con la persona y vuelve a preparar la lista completa.' }
  }
  return {
    listo: true,
    ...describePlan(plan, club),
    codigo: plan.code,
    que_hacer: 'Todavía no se guardó nada. Muestra este resumen completo, con sus avisos, y espera a que la persona diga que sí.',
  }
}

export async function applyChanges(club: McpClub, userId: string, requests: ChangeRequest[], sendEmails: boolean, code: string) {
  const plan = await planChanges(club, requests, sendEmails)
  if (plan.errors.length > 0) return { guardado: false, problemas: plan.errors, que_hacer: 'No se guardó nada. Vuelve a preparar los cambios.' }
  if (plan.code !== code) {
    return {
      guardado: false,
      problemas: ['Lo que se iba a guardar no es igual a lo que se mostró: cambió la lista, o alguien tocó esos datos en Apex.'],
      que_hacer: 'No se guardó nada. Prepara los cambios de nuevo y vuelve a pedir el sí.',
    }
  }

  const supabase = createAdminClient()
  const failed = new Map<number, string>()

  // Primero los pagos: registrar uno deja activo al alumno, así que la pausa tiene que ir después.
  const ops = plan.planned.flatMap(({ op }) => (op ? [op] : []))
  if (ops.length > 0) {
    const result = await applyPaymentImport({ clubId: club.id, userId, todayYmd: club.today, ops, sendReceipts: sendEmails, source: 'claude' })
    for (const { row, message } of result.failed) failed.set(row, message)
  }

  const stuck = new Set(plan.planned.filter(({ row }) => failed.has(row)).map(({ person }) => person.id))
  for (const { row, person, status, note } of plan.planned) {
    if (!status && !note) continue
    if (stuck.has(person.id)) {
      failed.set(row, 'No se hizo porque falló otro cambio del mismo alumno.')
      continue
    }
    try {
      if (status) await setMembership(supabase, club.id, person.id, status, { notifyAthlete: sendEmails })
      if (note) await addNote(supabase, club.id, person.id, note)
    } catch (error) {
      console.error('[mcp] cambio', row, error)
      failed.set(row, 'No se pudo guardar completo. Revisa la ficha antes de repetirlo.')
    }
  }

  revalidatePath('/dashboard', 'layout')

  const touched = new Set(plan.planned.map(({ person }) => person.id))
  const after = (await getPeople(club)).filter(({ id }) => touched.has(id))
  return {
    guardado: failed.size === 0,
    hechos: plan.planned.filter(({ row }) => !failed.has(row)).map(({ person, title }) => `${person.name}: ${title}`),
    ...(failed.size > 0 && {
      fallaron: plan.planned.flatMap(({ row, person, title }) => (failed.has(row) ? [`${person.name}: ${title}. ${failed.get(row)}`] : [])),
    }),
    correos: plan.emails,
    como_quedaron: after.map((person) => describePerson(person, club.today)),
  }
}

/** Agrega una línea a las notas de la ficha, sin pisar lo que alguien haya escrito mientras tanto. */
async function addNote(supabase: ReturnType<typeof createAdminClient>, clubId: string, athleteId: string, line: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: current, error } = await supabase.from('athletes').select('notes, updated_at').eq('id', athleteId).eq('club_id', clubId).single()
    if (error) throw new Error(error.message)
    const { data: saved, error: saveError } = await supabase
      .from('athletes')
      .update({ notes: [current.notes?.trim(), line].filter(Boolean).join('\n') })
      .eq('id', athleteId)
      .eq('club_id', clubId)
      .eq('updated_at', current.updated_at)
      .select('id')
    if (saveError) throw new Error(saveError.message)
    if (saved.length > 0) return
  }
  throw new Error('la ficha siguió cambiando mientras se anotaba')
}

