/**
 * Importación de la hoja "Cuotas" del Excel de estado de pagos.
 *
 * Dos pasos, ambos puros (sin base de datos):
 *  1. `readImportWorkbook` lee el archivo y verifica que tenga la forma esperada.
 *  2. `planPaymentImport` compara cada fila con lo que hay en Apex y devuelve los errores (si hay
 *     uno solo, no se aplica nada), las advertencias y las operaciones a ejecutar, con un resumen
 *     legible para que el admin las confirme.
 *
 * La regla de fondo: el archivo dice cómo deben quedar las cuotas; solo se cambia lo que difiere de
 * Apex. Un pago registrado nunca se deshace desde el Excel.
 */

import * as XLSX from 'xlsx'
import { ymdInTimeZone } from '@/lib/athlete-payment-export'
import {
  CONTROL_SHEET,
  FILE_STATUS_LABELS,
  INSTALLMENT_COLUMNS,
  INSTALLMENTS_SHEET,
  cellText,
  formatClp,
  formatYmd,
  isGatewayMethod,
  methodLabel,
  normalizeDocument,
  normalizeEmail,
  normalizeHeader,
  normalizeText,
  parseCellDate,
  parseCellMoney,
  parseFileMethod,
  parseFileStatus,
  parseRowId,
  type FileStatus,
  type ImportColumnKey,
} from '@/lib/payment-import-format'

/** Tope de filas por archivo: más que eso no es una planilla de cobranza sino un error. */
export const MAX_IMPORT_ROWS = 3000

// ─────────────────────────────────────────────────────────────
// 1. Lectura del archivo
// ─────────────────────────────────────────────────────────────

export type ImportRow = { row: number } & Record<ImportColumnKey, unknown>

export interface ImportIssue {
  /** Fila de Excel (la del encabezado es la 1); null = problema del archivo completo. */
  row: number | null
  athlete?: string | null
  message: string
}

export interface ImportControl {
  clubId: string | null
  /** updated_at de cada cuota al exportar, para avisar si cambió en Apex después. */
  versions: Map<string, string>
}

export type ReadImportResult =
  | { ok: true; rows: ImportRow[]; control: ImportControl | null }
  | { ok: false; errors: ImportIssue[] }

function fail(message: string): ReadImportResult {
  return { ok: false, errors: [{ row: null, message }] }
}

function findHeaderRow(aoa: unknown[][]): { index: number; map: Map<ImportColumnKey, number> } | null {
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const map = new Map<ImportColumnKey, number>()
    ;(aoa[i] ?? []).forEach((cell, c) => {
      const h = normalizeHeader(cellText(cell))
      if (!h) return
      const col = INSTALLMENT_COLUMNS.find(
        (col) => normalizeHeader(col.header) === h || (col.aliases ?? []).includes(h),
      )
      if (col && !map.has(col.key)) map.set(col.key, c)
    })
    // Fila de encabezados: la que tiene el ID o el Estado y al menos otras dos columnas conocidas
    // (la hoja "Alumnos" comparte Alumno, RUT y Email, pero no tiene ninguna de esas dos).
    if ((map.has('id') || map.has('status')) && map.size >= 3) return { index: i, map }
  }
  return null
}

function readControl(wb: XLSX.WorkBook): ImportControl | null {
  const ws = wb.Sheets[CONTROL_SHEET]
  if (!ws) return null
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null })
  const control: ImportControl = { clubId: null, versions: new Map() }
  for (const r of aoa) {
    const k = cellText(r?.[0])
    const v = cellText(r?.[1])
    if (k === 'club_id') control.clubId = v || null
    else if (/^[0-9a-f-]{36}$/i.test(k) && v) control.versions.set(k.toLowerCase(), v)
  }
  return control
}

export function readImportWorkbook(data: ArrayBuffer | Uint8Array): ReadImportResult {
  let wb: XLSX.WorkBook
  try {
    wb = XLSX.read(data instanceof Uint8Array ? data : new Uint8Array(data), { type: 'array' })
  } catch {
    return fail('No se pudo leer el archivo. Debe ser un Excel (.xlsx) descargado desde "Estado de pagos".')
  }
  if (!wb.SheetNames?.length) {
    return fail('No se pudo leer el archivo. Debe ser un Excel (.xlsx) descargado desde "Estado de pagos".')
  }

  // La hoja "Cuotas"; si se renombró o se copió a otro archivo, la primera hoja con sus encabezados.
  const isInstallments = (n: string) => normalizeText(n) === normalizeText(INSTALLMENTS_SHEET)
  const candidates = wb.SheetNames.filter((n) => n !== CONTROL_SHEET)
  let sheetName: string | null = null
  let aoa: unknown[][] = []
  let firstRow = 0
  let header: ReturnType<typeof findHeaderRow> = null
  for (const name of [...candidates.filter(isInstallments), ...candidates.filter((n) => !isInstallments(n))]) {
    const ws = wb.Sheets[name]
    if (!ws?.['!ref']) continue
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true })
    const h = findHeaderRow(rows)
    if (h) {
      sheetName = name
      aoa = rows
      firstRow = XLSX.utils.decode_range(ws['!ref']).s.r
      header = h
      break
    }
  }
  if (!sheetName || !header) {
    return fail(
      `El archivo no tiene la hoja "${INSTALLMENTS_SHEET}" con sus encabezados. Descarga "Estado de pagos" desde Apex, edita esa hoja sin cambiar la primera fila y súbelo de nuevo.`,
    )
  }
  const missing = INSTALLMENT_COLUMNS.filter((c) => c.required && !header.map.has(c.key)).map((c) => `"${c.header}"`)
  if (missing.length > 0) {
    return fail(
      `Faltan columnas en la hoja "${sheetName}": ${missing.join(', ')}. No borres ni renombres columnas del archivo.`,
    )
  }

  const rows: ImportRow[] = []
  for (let i = header.index + 1; i < aoa.length; i++) {
    const src = aoa[i] ?? []
    const row = { row: firstRow + i + 1 } as ImportRow
    let empty = true
    for (const col of INSTALLMENT_COLUMNS) {
      const c = header.map.get(col.key)
      const v = c === undefined ? null : (src[c] ?? null)
      row[col.key] = v
      if (cellText(v) !== '') empty = false
    }
    if (!empty) rows.push(row)
  }

  if (rows.length === 0) return fail(`La hoja "${sheetName}" no tiene filas con cuotas.`)
  if (rows.length > MAX_IMPORT_ROWS) {
    return fail(`El archivo tiene ${rows.length} filas; el máximo por importación es ${MAX_IMPORT_ROWS}.`)
  }

  return { ok: true, rows, control: readControl(wb) }
}

// ─────────────────────────────────────────────────────────────
// 2. Plan de cambios
// ─────────────────────────────────────────────────────────────

export interface SnapPayment {
  id: string
  athlete_id: string
  plan_id: string | null
  status: string
  amount: number | string | null
  due_date: string
  period_start: string | null
  period_end?: string | null
  paid_at: string | null
  payment_method: string | null
  concept: string | null
  notes: string | null
  is_waived?: boolean | null
  updated_at?: string | null
}

export interface SnapAthlete {
  id: string
  name: string
  email: string | null
  document_number: string | null
  status: string
  archived_at: string | null
}

export interface SnapSubscription {
  id: string
  athlete_id: string
  plan_id: string | null
  status: string
  next_billing_date: string | null
  plan: { name: string | null; price: number | string | null; billing_cycle: string | null } | null
}

export interface ImportContext {
  clubId: string
  /** Hoy en hora del club (YYYY-MM-DD). */
  todayYmd: string
  timeZone: string
  athletes: SnapAthlete[]
  /** Todas las cuotas del club. */
  payments: SnapPayment[]
  /** Las suscripciones que el archivo menciona (cuotas "Sin emitir"). */
  subscriptions: SnapSubscription[]
}

type UnpaidEdit = { amount?: number; due_date?: string; concept?: string; status?: 'pending' | 'overdue' }

export type ImportOp =
  /** Cuota impaga → pagada (renueva la suscripción si es de un plan). */
  | {
      kind: 'pay'
      row: number
      paymentId: string
      athleteId: string
      planId: string | null
      paidAt: string
      method: string
      amount: number
      originalAmount: number
      set: { due_date?: string; concept?: string }
      note: string | null
    }
  /** Corrección de una cuota ya pagada (monto, fecha, medio, concepto o vencimiento). */
  | {
      kind: 'correct'
      row: number
      paymentId: string
      athleteId: string
      set: { amount?: number; paid_at?: string; payment_method?: string; due_date?: string; concept?: string }
      note: string | null
    }
  /** Cambios a una cuota que sigue impaga. */
  | { kind: 'update'; row: number; paymentId: string; athleteId: string; set: UnpaidEdit; note: string | null }
  /** Condonar una cuota impaga. */
  | {
      kind: 'waive'
      row: number
      paymentId: string
      athleteId: string
      set: { amount?: number; due_date?: string; concept?: string }
      reason: string | null
    }
  /** Pagar la cuota que el plan ya debía cobrar pero todavía no se emitía. */
  | {
      kind: 'payUnissued'
      row: number
      subscriptionId: string
      athleteId: string
      planId: string
      periodStart: string
      planPrice: number
      concept: string
      paidAt: string
      method: string
      amount: number
      note: string | null
    }
  /** Condonar la cuota que el plan ya debía cobrar pero todavía no se emitía. Desde el Excel no se puede. */
  | {
      kind: 'waiveUnissued'
      row: number
      subscriptionId: string
      athleteId: string
      planId: string
      periodStart: string
      planPrice: number
      concept: string
      reason: string
    }
  /** Cobro nuevo (fila sin ID), sin plan asociado. */
  | {
      kind: 'create'
      row: number
      athleteId: string
      concept: string
      amount: number
      dueDate: string
      status: 'pending' | 'overdue' | 'paid'
      paidAt: string | null
      method: string | null
      note: string | null
    }

export type ImportChangeKind = 'pay' | 'correct' | 'update' | 'waive' | 'create'

export const CHANGE_KIND_LABELS: Record<ImportChangeKind, string> = {
  pay: 'Se marcarán como pagadas',
  create: 'Cobros nuevos',
  update: 'Cuotas impagas que se modifican',
  waive: 'Se condonarán',
  correct: 'Pagos ya registrados que se corrigen',
}

export interface PlannedChange {
  row: number
  kind: ImportChangeKind
  athleteName: string
  concept: string
  /** Monto que mueve la operación (pagado, condonado o cobrado). */
  amount: number
  details: string[]
}

export interface ImportPlan {
  errors: ImportIssue[]
  warnings: ImportIssue[]
  ops: ImportOp[]
  changes: PlannedChange[]
  totals: {
    rows: number
    unchanged: number
    byKind: Record<ImportChangeKind, { count: number; amount: number }>
  }
  /** Pagos de plan que, si el admin lo pide, envían comprobante por correo. */
  receiptCandidates: number
}

const UNPAID = new Set(['pending', 'overdue'])
const BILLED = new Set(['paid', 'pending', 'overdue'])

function money(v: number | string | null | undefined): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? Math.round(n) : 0
}

function emptyTotals(): ImportPlan['totals']['byKind'] {
  return {
    pay: { count: 0, amount: 0 },
    correct: { count: 0, amount: 0 },
    update: { count: 0, amount: 0 },
    waive: { count: 0, amount: 0 },
    create: { count: 0, amount: 0 },
  }
}

function athleteStatusLabel(status: string): string {
  return status === 'suspended' ? 'suspendido' : status === 'inactive' ? 'inactivo' : status
}

/** Concepto de la cuota del plan, igual al que pone el cron al emitirla. */
export function planInstallmentConcept(planName: string | null, periodStartYmd: string): string {
  const month = new Date(`${periodStartYmd}T12:00:00`).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  return `${planName ?? 'Plan'} – ${month}`
}

export function planPaymentImport(
  read: { rows: ImportRow[]; control: ImportControl | null },
  ctx: ImportContext,
): ImportPlan {
  const errors: ImportIssue[] = []
  const warnings: ImportIssue[] = []
  const ops: ImportOp[] = []
  const changes: PlannedChange[] = []
  let unchanged = 0
  const today = ctx.todayYmd

  if (read.control?.clubId && read.control.clubId !== ctx.clubId) {
    errors.push({
      row: null,
      message:
        'Este archivo se descargó desde otra cuenta. Descarga «Estado de pagos» desde aquí y vuelve a intentarlo.',
    })
    return { errors, warnings, ops, changes, totals: { rows: read.rows.length, unchanged: 0, byKind: emptyTotals() }, receiptCandidates: 0 }
  }

  // ── Índices ──
  const paymentsById = new Map(ctx.payments.map((p) => [p.id.toLowerCase(), p]))
  const paymentsByAthlete = new Map<string, SnapPayment[]>()
  for (const p of ctx.payments) {
    const list = paymentsByAthlete.get(p.athlete_id) ?? []
    list.push(p)
    paymentsByAthlete.set(p.athlete_id, list)
  }
  const athletesById = new Map(ctx.athletes.map((a) => [a.id, a]))
  const athletesByDoc = new Map<string, SnapAthlete[]>()
  const athletesByEmail = new Map<string, SnapAthlete[]>()
  for (const a of ctx.athletes) {
    const d = normalizeDocument(a.document_number)
    if (d) athletesByDoc.set(d, [...(athletesByDoc.get(d) ?? []), a])
    const e = normalizeEmail(a.email)
    if (e) athletesByEmail.set(e, [...(athletesByEmail.get(e) ?? []), a])
  }
  const subsById = new Map(ctx.subscriptions.map((s) => [s.id.toLowerCase(), s]))

  const seenIds = new Map<string, number>()
  const seenNew = new Map<string, number>()

  for (const r of read.rows) {
    const rowErrors: string[] = []
    const rowWarnings: string[] = []
    let athleteName = cellText(r.athlete) || null
    const err = (m: string) => rowErrors.push(m)
    const warn = (m: string) => rowWarnings.push(m)

    // ── Valores de la fila ──
    const rawStatus = cellText(r.status)
    const status = parseFileStatus(r.status)
    const due = parseCellDate(r.dueDate)
    const amount = parseCellMoney(r.amount)
    const paid = parseCellDate(r.paidAt)
    const method = parseFileMethod(r.method)
    const concept = cellText(r.concept)
    const note = cellText(r.note) || null
    const docN = normalizeDocument(cellText(r.document))
    const emailN = normalizeEmail(cellText(r.email))

    if (status === null) err('Falta el Estado.')
    else if (status === 'invalid')
      err(`El Estado "${rawStatus}" no es válido. Usa: Pendiente, Vencida, Pagada, Condonada o Sin emitir.`)
    if (!due.ok) err(`El Vencimiento "${cellText(r.dueDate)}" no es una fecha válida (usa dd-mm-aaaa).`)
    if (!amount.ok) err(`El Monto "${cellText(r.amount)}" no es un número.`)
    else if (amount.value !== null && amount.value < 0) err('El Monto no puede ser negativo.')
    if (!paid.ok) err(`La Fecha de pago "${cellText(r.paidAt)}" no es una fecha válida (usa dd-mm-aaaa).`)
    else if (paid.ymd && paid.ymd > today) err(`La Fecha de pago (${formatYmd(paid.ymd)}) es posterior a hoy.`)

    const rowId = parseRowId(r.id)
    let methodId = method.ok ? method.method : null
    let methodIsGateway = method.ok && method.gateway
    if (!method.ok) {
      // Un medio poco común que Apex exportó tal cual (y nadie tocó) no es un error.
      const existing = rowId.kind === 'payment' ? paymentsById.get(rowId.paymentId) : undefined
      if (existing?.payment_method && normalizeText(cellText(r.method)) === normalizeText(methodLabel(existing.payment_method))) {
        methodId = existing.payment_method
        methodIsGateway = isGatewayMethod(existing.payment_method)
      } else {
        err(`El Medio de pago "${cellText(r.method)}" no es válido. Usa: Efectivo, Transferencia, Tarjeta, Manual u Otro.`)
      }
    }
    if (rowId.kind === 'invalid') {
      err(`El ID "${cellText(r.id)}" no es válido. No modifiques esa columna; para agregar un cobro deja el ID vacío.`)
    } else if (rowId.kind !== 'new') {
      const key = rowId.kind === 'payment' ? rowId.paymentId : `${rowId.subscriptionId}:${rowId.dueYmd}`
      const prev = seenIds.get(key)
      if (prev) err(`Esta cuota está repetida (también en la fila ${prev}).`)
      else seenIds.set(key, r.row)
    }

    const parsedOk = rowErrors.length === 0
    const fileStatus = parsedOk ? (status as FileStatus) : null
    const dueYmd = due.ok ? due.ymd : null
    const amountValue = amount.ok ? amount.value : null
    const paidYmd = paid.ok ? paid.ymd : null

    /** RUT/email de la fila coherentes con el alumno de la cuota (si ambos lados tienen dato). */
    const checkIdentity = (athlete: SnapAthlete) => {
      const docDb = normalizeDocument(athlete.document_number)
      const emailDb = normalizeEmail(athlete.email)
      const docCmp = docN && docDb ? docN === docDb : null
      const emailCmp = emailN && emailDb ? emailN === emailDb : null
      if ((docCmp === false || emailCmp === false) && docCmp !== true && emailCmp !== true) {
        err(
          `El RUT/Email no corresponde al alumno de esta cuota (${athlete.name}). No cambies los datos del alumno en filas existentes; para otro alumno agrega una fila nueva sin ID.`,
        )
      }
    }

    const paidDefaults = (existingMethod: string | null) => {
      const at = paidYmd ?? today
      if (!paidYmd) warn(`Sin Fecha de pago: se registrará con la fecha de hoy (${formatYmd(today)}).`)
      let m = methodId
      if (methodIsGateway) {
        err(
          `No se puede registrar a mano un pago por ${methodLabel(methodId)}. Usa Efectivo, Transferencia, Tarjeta, Manual u Otro.`,
        )
      }
      if (!m) m = existingMethod && !isGatewayMethod(existingMethod) ? existingMethod : 'manual'
      return { at, method: m }
    }

    const paidDateWithoutPaid = () => {
      if (paidYmd && fileStatus !== 'paid') {
        err('Tiene Fecha de pago pero el Estado no es Pagada: cambia el Estado a Pagada o borra la fecha.')
      }
    }

    // ── Cuota existente ──
    if (parsedOk && rowId.kind === 'payment') {
      const p = paymentsById.get(rowId.paymentId)
      const athlete = p ? athletesById.get(p.athlete_id) : undefined
      if (!p || !athlete) {
        err('Esta cuota no existe aquí: puede que se haya eliminado, o que el archivo sea de otra cuenta.')
      } else {
        athleteName = athlete.name
        checkIdentity(athlete)

        const dbAmount = money(p.amount)
        const dbDue = p.due_date.slice(0, 10)
        const dbConcept = (p.concept ?? '').trim()
        const dbPaidYmd = p.paid_at ? ymdInTimeZone(p.paid_at, ctx.timeZone) : null
        const gateway = isGatewayMethod(p.payment_method)
        const newNote = note && !(p.notes ?? '').includes(note) ? note : null

        const exported = read.control?.versions.get(p.id.toLowerCase())
        const stale = !!exported && !!p.updated_at && Date.parse(p.updated_at) > Date.parse(exported) + 1000

        if (amountValue === null) err('Falta el Monto.')
        if (!dueYmd) err('Falta el Vencimiento.')
        if (!concept) err('Falta el Concepto.')

        // Cambios comunes a todas las cuotas.
        const details: string[] = []
        const amountChanged = amountValue !== null && amountValue !== dbAmount
        const dueChanged = !!dueYmd && dueYmd !== dbDue
        const conceptChanged = !!concept && concept !== dbConcept
        if (conceptChanged) details.push(`Concepto: "${dbConcept}" → "${concept}"`)
        if (dueChanged) details.push(`Vencimiento: ${formatYmd(dbDue)} → ${formatYmd(dueYmd)}`)

        if (rowErrors.length > 0) {
          // ya reportado
        } else if (UNPAID.has(p.status)) {
          if (fileStatus === 'unissued') {
            err('"Sin emitir" solo aplica a cuotas que aún no se emiten. Usa Pendiente, Vencida, Pagada o Condonada.')
          }
          paidDateWithoutPaid()
          const anyEdit = amountChanged || dueChanged || conceptChanged || fileStatus === 'paid' || fileStatus === 'waived'
          if (gateway && anyEdit) {
            err(
              `Esta cuota tiene un pago en línea (${methodLabel(p.payment_method)}) en curso: se confirma sola y no se modifica desde el Excel.`,
            )
          }

          if (rowErrors.length === 0 && fileStatus === 'paid') {
            const { at, method: m } = paidDefaults(p.payment_method)
            const set: { due_date?: string; concept?: string } = {}
            if (dueChanged) set.due_date = dueYmd!
            if (conceptChanged) set.concept = concept
            const payDetails = [`Pagada el ${formatYmd(at)} · ${methodLabel(m)}`]
            if (amountChanged) payDetails.push(`Monto pagado ${formatClp(amountValue!)} (la cuota era ${formatClp(dbAmount)})`)
            if (newNote) details.push(`Nota: "${newNote}"`)
            if (rowErrors.length === 0) {
              ops.push({
                kind: 'pay',
                row: r.row,
                paymentId: p.id,
                athleteId: athlete.id,
                planId: p.plan_id,
                paidAt: at,
                method: m,
                amount: amountValue!,
                originalAmount: dbAmount,
                set,
                note: newNote,
              })
              changes.push({ row: r.row, kind: 'pay', athleteName: athlete.name, concept: concept || dbConcept, amount: amountValue!, details: [...payDetails, ...details] })
            }
          } else if (rowErrors.length === 0 && fileStatus === 'waived') {
            const set: { amount?: number; due_date?: string; concept?: string } = {}
            if (amountChanged) {
              set.amount = amountValue!
              details.push(`Monto: ${formatClp(dbAmount)} → ${formatClp(amountValue!)}`)
            }
            if (dueChanged) set.due_date = dueYmd!
            if (conceptChanged) set.concept = concept
            ops.push({ kind: 'waive', row: r.row, paymentId: p.id, athleteId: athlete.id, set, reason: note })
            changes.push({
              row: r.row,
              kind: 'waive',
              athleteName: athlete.name,
              concept: concept || dbConcept,
              amount: amountValue ?? dbAmount,
              details: [note ? `Condonada · motivo: "${note}"` : 'Condonada', ...details],
            })
          } else if (rowErrors.length === 0) {
            // Sigue impaga: solo cambian sus datos.
            const set: UnpaidEdit = {}
            if (amountChanged) {
              set.amount = amountValue!
              details.push(`Monto: ${formatClp(dbAmount)} → ${formatClp(amountValue!)}`)
            }
            if (dueChanged) {
              set.due_date = dueYmd!
              const next = dueYmd! < today ? 'overdue' : 'pending'
              if (next !== p.status) set.status = next
            }
            if (conceptChanged) set.concept = concept
            if (newNote) details.push(`Nota: "${newNote}"`)
            if (Object.keys(set).length === 0 && !newNote) {
              unchanged++
            } else {
              ops.push({ kind: 'update', row: r.row, paymentId: p.id, athleteId: athlete.id, set, note: newNote })
              changes.push({ row: r.row, kind: 'update', athleteName: athlete.name, concept: concept || dbConcept, amount: amountValue ?? dbAmount, details })
            }
          }
        } else if (p.status === 'paid') {
          if (fileStatus !== 'paid') {
            warn(
              `Esta cuota ya está pagada en Apex (${formatYmd(dbPaidYmd)}). Un pago registrado no se deshace desde el Excel: se deja como está.`,
            )
            unchanged++
          } else {
            const set: { amount?: number; paid_at?: string; payment_method?: string; due_date?: string; concept?: string } = {}
            if (!paidYmd) err('La Fecha de pago no puede quedar vacía en una cuota pagada.')
            const paidChanged = !!paidYmd && paidYmd !== dbPaidYmd
            const methodChanged = !!methodId && methodId !== p.payment_method
            if (gateway && (amountChanged || paidChanged || methodChanged)) {
              err(`Pago hecho por ${methodLabel(p.payment_method)}: su monto, fecha y medio no se modifican.`)
            }
            if (methodChanged && methodIsGateway) {
              err(`No se puede asignar a mano el medio ${methodLabel(methodId)}. Usa Efectivo, Transferencia, Tarjeta, Manual u Otro.`)
            }
            if (amountChanged) {
              set.amount = amountValue!
              details.push(`Monto: ${formatClp(dbAmount)} → ${formatClp(amountValue!)}`)
            }
            if (paidChanged) {
              set.paid_at = paidYmd!
              details.push(`Fecha de pago: ${formatYmd(dbPaidYmd)} → ${formatYmd(paidYmd)}`)
            }
            if (methodChanged) {
              set.payment_method = methodId!
              details.push(`Medio: ${methodLabel(p.payment_method)} → ${methodLabel(methodId)}`)
            }
            if (dueChanged) set.due_date = dueYmd!
            if (conceptChanged) set.concept = concept
            if (newNote) details.push(`Nota: "${newNote}"`)
            if (rowErrors.length === 0) {
              if (Object.keys(set).length === 0 && !newNote) {
                unchanged++
              } else {
                ops.push({ kind: 'correct', row: r.row, paymentId: p.id, athleteId: athlete.id, set, note: newNote })
                changes.push({ row: r.row, kind: 'correct', athleteName: athlete.name, concept: concept || dbConcept, amount: amountValue ?? dbAmount, details })
              }
            }
          }
        } else {
          // Anulada, condonada o fallida.
          const what = p.is_waived ? 'condonada' : 'anulada'
          if (fileStatus === 'waived' && p.is_waived) {
            unchanged++
          } else if (fileStatus === 'paid') {
            err(
              `Esta cuota está ${what} en Apex y no se puede marcar pagada. Si el alumno pagó, agrega el pago como fila nueva sin ID.`,
            )
          } else {
            warn(`Esta cuota está ${what} en Apex; se deja como está.`)
            unchanged++
          }
        }

        if (stale && rowErrors.length === 0 && changes.at(-1)?.row === r.row) {
          warn('Esta cuota cambió en Apex después de descargar el archivo: revisa que los valores del Excel sigan siendo los correctos.')
        }
      }
    }

    // ── Cuota que el plan ya debía cobrar y aún no se emite ──
    if (parsedOk && rowId.kind === 'unissued') {
      const sub = subsById.get(rowId.subscriptionId)
      const athlete = sub ? athletesById.get(sub.athlete_id) : undefined
      if (!sub || !athlete) {
        err('Esta cuota sin emitir ya no existe en Apex. Descarga el archivo de nuevo.')
      } else {
        athleteName = athlete.name
        checkIdentity(athlete)
        const price = money(sub.plan?.price)
        const date = rowId.dueYmd
        paidDateWithoutPaid()

        if (rowErrors.length > 0) {
          // ya reportado
        } else if (fileStatus === 'unissued') {
          if ((amountValue !== null && amountValue !== price) || (dueYmd && dueYmd !== date)) {
            err(
              'Una cuota "Sin emitir" no se edita: márcala como Pagada o déjala como está (se emite sola en su fecha de cobro).',
            )
          } else {
            unchanged++
          }
        } else if (fileStatus === 'pending' || fileStatus === 'overdue') {
          err(
            `Una cuota "Sin emitir" no se puede dejar ${FILE_STATUS_LABELS[fileStatus]}: se emite sola en su fecha de cobro. Déjala como "Sin emitir" o márcala como Pagada.`,
          )
        } else if (fileStatus === 'waived') {
          err('Una cuota sin emitir no se puede condonar. Si no corresponde cobrarla, ajusta el plan del alumno en el panel.')
        } else {
          // Pagada.
          if (dueYmd && dueYmd !== date) err('No cambies el Vencimiento de una cuota "Sin emitir".')
          if (amountValue === null) err('Falta el Monto pagado.')
          // ¿El cron la emitió después de exportar? Entonces se paga esa cuota.
          const issued = (paymentsByAthlete.get(athlete.id) ?? []).find(
            (p) => BILLED.has(p.status) && (p.period_start ?? p.due_date)?.slice(0, 10) === date,
          )
          if (rowErrors.length > 0) {
            // ya reportado
          } else if (issued?.status === 'paid') {
            warn('Esta cuota ya figura pagada en Apex; se deja como está.')
            unchanged++
          } else if (issued) {
            if (isGatewayMethod(issued.payment_method)) {
              err(
                `Esta cuota tiene un pago en línea (${methodLabel(issued.payment_method)}) en curso: se confirma sola y no se marca a mano.`,
              )
            } else {
              const { at, method: m } = paidDefaults(issued.payment_method)
              if (rowErrors.length === 0) {
                const issuedAmount = money(issued.amount)
                ops.push({
                  kind: 'pay',
                  row: r.row,
                  paymentId: issued.id,
                  athleteId: athlete.id,
                  planId: issued.plan_id,
                  paidAt: at,
                  method: m,
                  amount: amountValue!,
                  originalAmount: issuedAmount,
                  set: {},
                  note,
                })
                const d = [`Pagada el ${formatYmd(at)} · ${methodLabel(m)}`]
                if (amountValue !== issuedAmount) d.push(`Monto pagado ${formatClp(amountValue!)} (la cuota era ${formatClp(issuedAmount)})`)
                if (note) d.push(`Nota: "${note}"`)
                changes.push({ row: r.row, kind: 'pay', athleteName: athlete.name, concept: issued.concept ?? concept, amount: amountValue!, details: d })
              }
            }
          } else if (sub.status !== 'active' || sub.next_billing_date?.slice(0, 10) !== date || !sub.plan_id) {
            err(
              'Esta cuota "Sin emitir" ya no corresponde: el plan o la fecha de cobro del alumno cambió después de descargar el archivo. Descarga el archivo de nuevo.',
            )
          } else {
            const { at, method: m } = paidDefaults(null)
            if (rowErrors.length === 0) {
              const c = planInstallmentConcept(sub.plan?.name ?? null, date)
              ops.push({
                kind: 'payUnissued',
                row: r.row,
                subscriptionId: sub.id,
                athleteId: athlete.id,
                planId: sub.plan_id,
                periodStart: date,
                planPrice: price,
                concept: c,
                paidAt: at,
                method: m,
                amount: amountValue!,
                note,
              })
              const d = [`Se emite y queda pagada el ${formatYmd(at)} · ${methodLabel(m)}`]
              if (amountValue !== price) d.push(`Monto pagado ${formatClp(amountValue!)} (el plan cobra ${formatClp(price)})`)
              if (note) d.push(`Nota: "${note}"`)
              changes.push({ row: r.row, kind: 'pay', athleteName: athlete.name, concept: c, amount: amountValue!, details: d })
            }
          }
        }
      }
    }

    // ── Cobro nuevo ──
    if (parsedOk && rowId.kind === 'new') {
      let athlete: SnapAthlete | null = null
      const rawDoc = cellText(r.document)
      const rawEmail = cellText(r.email)
      if (!docN && !emailN) {
        err('Fila nueva sin ID: indica el RUT o el Email del alumno.')
      } else {
        const byDoc = docN ? (athletesByDoc.get(docN) ?? []) : null
        const byEmail = emailN ? (athletesByEmail.get(emailN) ?? []) : null
        let candidates: SnapAthlete[] = []
        if (byDoc && byDoc.length === 0) err(`No hay ningún alumno registrado con el RUT ${rawDoc}.`)
        if (byEmail && byEmail.length === 0) err(`No hay ningún alumno registrado con el email ${rawEmail}.`)
        if (rowErrors.length === 0) {
          candidates = byDoc && byEmail ? byDoc.filter((a) => byEmail.includes(a)) : (byDoc ?? byEmail ?? [])
          if (byDoc && byEmail && candidates.length === 0) {
            err(`El RUT ${rawDoc} y el email ${rawEmail} corresponden a alumnos distintos.`)
          }
        }
        const live = candidates.filter((a) => !a.archived_at)
        if (rowErrors.length === 0) {
          if (live.length > 1) {
            err(
              `Hay ${live.length} alumnos con ese ${docN ? 'RUT' : 'email'} (${live.map((a) => a.name).join(', ')}). Agrega el ${docN && !emailN ? 'email' : 'RUT'} para distinguirlos.`,
            )
          } else if (live.length === 1) {
            athlete = live[0]
          } else if (candidates.length > 0) {
            err(`${candidates[0].name} está dado de baja; no se le pueden registrar cobros.`)
          }
        }
      }

      if (athlete) athleteName = athlete.name
      if (!concept) err('Falta el Concepto.')
      else if (concept.length < 2) err('El Concepto debe tener al menos 2 caracteres.')
      if (!dueYmd) err('Falta el Vencimiento.')
      if (amountValue === null) err('Falta el Monto.')
      else if (amountValue === 0) err('El Monto de un cobro nuevo debe ser mayor a 0.')
      if (fileStatus === 'waived' || fileStatus === 'unissued') {
        err('Un cobro nuevo solo puede quedar Pendiente, Vencida o Pagada.')
      }
      paidDateWithoutPaid()

      if (athlete && rowErrors.length === 0) {
        if (athlete.status !== 'active') warn(`${athlete.name} está ${athleteStatusLabel(athlete.status)}.`)

        const key = `${athlete.id}|${normalizeText(concept)}|${amountValue}|${dueYmd}`
        const dupInDb = (paymentsByAthlete.get(athlete.id) ?? []).some(
          (p) =>
            BILLED.has(p.status) &&
            normalizeText(p.concept ?? '') === normalizeText(concept) &&
            money(p.amount) === amountValue &&
            p.due_date.slice(0, 10) === dueYmd,
        )
        const prev = seenNew.get(key)
        if (dupInDb) {
          err(
            'Ya existe un cobro igual en Apex (mismo alumno, concepto, monto y vencimiento). Si ya lo importaste, borra esta fila; si es otro cobro, cambia el Concepto.',
          )
        } else if (prev) {
          err(`Está repetida con la fila ${prev} (mismo alumno, concepto, monto y vencimiento). Si son dos cobros distintos, cambia el Concepto.`)
        } else {
          seenNew.set(key, r.row)
        }

        let paidAt: string | null = null
        // Solo lo pagado lleva medio: en una cuota por cobrar diría que la persona ya avisó que pagó.
        let m: string | null = null
        if (fileStatus === 'paid') {
          const d = paidDefaults(null)
          paidAt = d.at
          m = d.method
        }
        if (rowErrors.length === 0) {
          const st: 'pending' | 'overdue' | 'paid' = fileStatus === 'paid' ? 'paid' : dueYmd! < today ? 'overdue' : 'pending'
          ops.push({
            kind: 'create',
            row: r.row,
            athleteId: athlete.id,
            concept,
            amount: amountValue!,
            dueDate: dueYmd!,
            status: st,
            paidAt,
            method: m,
            note,
          })
          const d = [
            st === 'paid' ? `Pagado el ${formatYmd(paidAt)} · ${methodLabel(m)}` : `${FILE_STATUS_LABELS[st]} · vence ${formatYmd(dueYmd)}`,
          ]
          if (note) d.push(`Nota: "${note}"`)
          changes.push({ row: r.row, kind: 'create', athleteName: athlete.name, concept, amount: amountValue!, details: d })
        }
      }
    }

    for (const m of rowErrors) errors.push({ row: r.row, athlete: athleteName, message: m })
    // Con errores en la fila, sus advertencias sobran (la fila no se aplica).
    if (rowErrors.length === 0) for (const m of rowWarnings) warnings.push({ row: r.row, athlete: athleteName, message: m })
  }

  // Una fila con error pudo alcanzar a dejar su operación: si hay errores, no se aplica nada.
  const byKind = emptyTotals()
  for (const c of changes) {
    byKind[c.kind].count++
    byKind[c.kind].amount += c.amount
  }

  const receiptCandidates = ops.filter((o) => (o.kind === 'pay' && !!o.planId) || o.kind === 'payUnissued').length

  return {
    errors,
    warnings,
    ops: errors.length > 0 ? [] : ops,
    changes: errors.length > 0 ? [] : changes,
    totals: { rows: read.rows.length, unchanged, byKind },
    receiptCandidates: errors.length > 0 ? 0 : receiptCandidates,
  }
}
