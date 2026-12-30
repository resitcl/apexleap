/**
 * Arma el Excel "Estado de pagos" a partir de los alumnos ya leídos:
 *  - Alumnos: una fila por alumno con su situación (solo lectura).
 *  - Cuotas: una fila por cuota, editable y reimportable (ver `payment-import.ts`).
 *  - Resumen e Instrucciones.
 *  - _apex (oculta): club y versión de cada cuota, para validar la importación.
 * Separado de la ruta para poder generarlo y revisarlo sin base de datos ni sesión.
 */

import * as XLSX from 'xlsx'
import { nowInTimeZone } from '@/lib/billing-utils'
import { paymentMethodLabel } from '@/lib/payment-methods'
import { ATHLETE_PAYMENT_STATUSES, ATHLETE_PAYMENT_STATUS_LABELS } from '@/lib/payment-status'
import {
  buildAthletePaymentSnapshot,
  monthBounds,
  MONTH_CHARGE_LABELS,
  unissuedCharge,
  ymdInTimeZone,
  type AthletePaymentSnapshot,
  type ExportAthleteRow,
  type ExportPaymentRow,
} from '@/lib/athlete-payment-export'
import {
  CONTROL_SHEET,
  EXCEL_EPOCH_MS,
  FILE_STATUS_LABELS,
  INSTALLMENT_COLUMNS,
  INSTALLMENTS_SHEET,
  unissuedRowId,
  type ImportColumnKey,
} from '@/lib/payment-import-format'
import { planInstallmentConcept } from '@/lib/payment-import'

export type PaymentStatusExportAthlete = ExportAthleteRow & {
  id: string
  name: string
  email: string | null
  phone: string | null
  document_number: string | null
  category: string | null
}

const MONEY_FMT = '"$"#,##0'
const DATE_FMT = 'dd-mm-yyyy'

type Cell = XLSX.CellObject | string | number | null

/** Fecha de solo día como fecha real de Excel (se puede ordenar y filtrar), sin corrimiento de zona. */
function dateCell(ymd: string | null): Cell {
  if (!ymd) return null
  const [y, m, d] = ymd.split('-').map(Number)
  return { t: 'n', v: (Date.UTC(y, m - 1, d) - EXCEL_EPOCH_MS) / 86_400_000, z: DATE_FMT }
}

function moneyCell(n: number | null): Cell {
  return n == null ? null : { t: 'n', v: Math.round(n), z: MONEY_FMT }
}

function sheetFrom(rows: Cell[][], widths: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = widths.map((wch) => ({ wch }))
  return ws
}

/**
 * @param todayYmd hoy en hora del club (YYYY-MM-DD)
 * @param timeZone zona del club
 */
export function buildPaymentStatusWorkbook(opts: {
  clubId: string
  clubName: string
  athletes: PaymentStatusExportAthlete[]
  todayYmd: string
  timeZone: string
}): XLSX.WorkBook {
  const { clubName, todayYmd, timeZone } = opts
  const rows = opts.athletes
    .map((athlete) => ({ athlete, snap: buildAthletePaymentSnapshot(athlete, todayYmd, timeZone) }))
    .sort((x, y) => x.athlete.name.localeCompare(y.athlete.name, 'es'))

  const firstOfMonth = new Date(`${todayYmd.slice(0, 7)}-01T12:00:00`)
  const monthName = firstOfMonth.toLocaleDateString('es-CL', { month: 'long' })
  const monthLabel = firstOfMonth.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })

  // ── Hoja 1: listado ──
  const headers = [
    'Alumno',
    'RUT / Documento',
    'Email',
    'Teléfono',
    'Categoría',
    'Plan',
    'Valor plan',
    'Estado de pago',
    'Fecha último pago',
    'Monto último pago',
    'Medio último pago',
    'Concepto último pago',
    `Vencimiento cuota ${monthName}`,
    `Monto cuota ${monthName}`,
    `Estado cuota ${monthName}`,
    `Saldo ${monthName}`,
    'Deuda meses anteriores',
    'Total por pagar',
  ]
  const listRows: Cell[][] = [
    headers,
    ...rows.map(({ athlete: a, snap: s }) => [
      a.name,
      a.document_number || null,
      a.email || null,
      a.phone || null,
      a.category || null,
      s.planName,
      moneyCell(s.planPrice),
      ATHLETE_PAYMENT_STATUS_LABELS[s.status],
      dateCell(s.lastPayment?.date ?? null),
      moneyCell(s.lastPayment?.amount ?? null),
      s.lastPayment ? paymentMethodLabel(s.lastPayment.method) : null,
      s.lastPayment?.concept ?? null,
      dateCell(s.month.dueDate),
      moneyCell(s.month.amount),
      MONTH_CHARGE_LABELS[s.month.state],
      moneyCell(s.month.unpaid),
      moneyCell(s.previousDebt),
      moneyCell(s.totalToPay),
    ]),
  ]
  const listSheet = sheetFrom(listRows, [28, 14, 28, 15, 14, 22, 11, 13, 13, 13, 15, 30, 14, 12, 22, 11, 13, 13])
  listSheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: listRows.length - 1, c: headers.length - 1 } }),
  }

  // ── Hoja 2: resumen ──
  const sum = (pick: (s: AthletePaymentSnapshot) => number) => rows.reduce((acc, { snap }) => acc + pick(snap), 0)
  const monthTotal = sum((s) => s.month.amount)
  const monthUnpaid = sum((s) => s.month.unpaid)
  const now = nowInTimeZone(timeZone)
  const pad = (n: number) => String(n).padStart(2, '0')
  const generatedAt = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`

  const summaryRows: Cell[][] = [
    ['Estado de pagos · alumnos activos'],
    [],
    ['Academia o club', clubName],
    ['Mes', monthLabel],
    ['Generado', `${generatedAt} (hora local)`],
    ['Alumnos activos', rows.length],
    [],
    ['Estado de pago', 'Alumnos'],
    ...ATHLETE_PAYMENT_STATUSES.map((st) => [
      ATHLETE_PAYMENT_STATUS_LABELS[st],
      rows.filter(({ snap }) => snap.status === st).length,
    ]),
    [],
    [`Cuotas de ${monthName}`, moneyCell(monthTotal)],
    [`Pagado de ${monthName}`, moneyCell(monthTotal - monthUnpaid)],
    [`Saldo por cobrar de ${monthName}`, moneyCell(monthUnpaid)],
    ['Deuda de meses anteriores', moneyCell(sum((s) => s.previousDebt))],
    ['Total por cobrar', moneyCell(sum((s) => s.totalToPay))],
    [],
    ['Cómo leer este archivo'],
    ['Incluye solo alumnos con estado Activo: no aparecen los suspendidos ni los dados de baja.'],
    [`Cuota de ${monthName}: la cuota que vence este mes o, si aún no se emite, la que programa su plan.`],
    ['"Programada (sin emitir)": el plan la cobra este mes y todavía no llega su fecha de cobro.'],
    ['Saldo: lo que falta pagar de este mes. Total por pagar = saldo del mes + deuda de meses anteriores.'],
  ]

  // ── Hoja 3: cuotas editables ──
  const installments = installmentRows(rows.map(({ athlete }) => athlete), todayYmd, timeZone)
  const instHeaders = INSTALLMENT_COLUMNS.map((c) => c.header)
  const instRows: Cell[][] = [
    instHeaders,
    ...installments.map((r) => INSTALLMENT_COLUMNS.map((c) => r.cells[c.key] ?? null)),
  ]
  const instSheet = sheetFrom(instRows, INSTALLMENT_COLUMNS.map((c) => c.width))
  instSheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: instRows.length - 1, c: instHeaders.length - 1 } }),
  }

  // ── Hoja oculta de control ──
  const controlRows: Cell[][] = [
    ['club_id', opts.clubId],
    ['generado', new Date().toISOString()],
    ['formato', 1],
    [],
    ['cuota', 'actualizada'],
    ...installments.filter((r) => r.paymentId && r.updatedAt).map((r) => [r.paymentId!, r.updatedAt!]),
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, listSheet, 'Alumnos')
  XLSX.utils.book_append_sheet(wb, instSheet, INSTALLMENTS_SHEET)
  XLSX.utils.book_append_sheet(wb, sheetFrom(summaryRows, [32, 24]), 'Resumen')
  XLSX.utils.book_append_sheet(wb, sheetFrom(instructionRows(monthName), [110]), 'Instrucciones')
  XLSX.utils.book_append_sheet(wb, sheetFrom(controlRows, [40, 28]), CONTROL_SHEET)
  wb.Workbook = { Sheets: wb.SheetNames.map((name) => ({ name, Hidden: name === CONTROL_SHEET ? 1 : 0 })) }
  return wb
}

const UNPAID = new Set(['pending', 'overdue'])

interface InstallmentRow {
  paymentId: string | null
  updatedAt: string | null
  due: string
  cells: Partial<Record<ImportColumnKey, Cell>>
}

function paymentPlanName(p: ExportPaymentRow): string | null {
  const raw = p.plans ?? null
  const plan = Array.isArray(raw) ? (raw[0] ?? null) : raw
  return plan?.name ?? null
}

/**
 * Cuotas que se pueden editar y reimportar: todas las impagas, las que vencen este mes (pagadas o
 * no), las pagadas este mes y la que el plan ya debería cobrar pero aún no se emite. Los pagos
 * antiguos ya pagados quedan fuera para que no se editen por error.
 */
export function installmentRows(
  athletes: PaymentStatusExportAthlete[],
  todayYmd: string,
  timeZone: string,
): InstallmentRow[] {
  const { start, end } = monthBounds(todayYmd)
  const out: InstallmentRow[] = []

  for (const a of athletes) {
    const identity = {
      athlete: a.name,
      document: a.document_number || null,
      email: a.email || null,
    }
    const list: InstallmentRow[] = []

    for (const p of a.payments ?? []) {
      if (!p.id || !p.due_date) continue
      const due = p.due_date.slice(0, 10)
      const paidYmd = p.status === 'paid' && p.paid_at ? ymdInTimeZone(p.paid_at, timeZone) : null
      const include =
        UNPAID.has(p.status) || (p.status === 'paid' && ((due >= start && due <= end) || (!!paidYmd && paidYmd >= start)))
      if (!include) continue

      const label =
        p.status === 'paid'
          ? FILE_STATUS_LABELS.paid
          : p.status === 'overdue' || due < todayYmd
            ? FILE_STATUS_LABELS.overdue
            : FILE_STATUS_LABELS.pending
      list.push({
        paymentId: p.id,
        updatedAt: p.updated_at ?? null,
        due,
        cells: {
          ...identity,
          concept: p.concept ?? null,
          plan: paymentPlanName(p),
          dueDate: dateCell(due),
          amount: moneyCell(Number(p.amount ?? 0)),
          status: label,
          paidAt: dateCell(paidYmd),
          method: p.payment_method ? paymentMethodLabel(p.payment_method) : null,
          note: null,
          id: p.id,
        },
      })
    }

    const unissued = unissuedCharge(a, todayYmd)
    if (unissued?.subscriptionId) {
      list.push({
        paymentId: null,
        updatedAt: null,
        due: unissued.date,
        cells: {
          ...identity,
          concept: planInstallmentConcept(unissued.planName, unissued.date),
          plan: unissued.planName,
          dueDate: dateCell(unissued.date),
          amount: moneyCell(unissued.amount),
          status: FILE_STATUS_LABELS.unissued,
          paidAt: null,
          method: null,
          note: null,
          id: unissuedRowId(unissued.subscriptionId, unissued.date),
        },
      })
    }

    list.sort((x, y) => x.due.localeCompare(y.due))
    out.push(...list)
  }
  return out
}

function instructionRows(monthName: string): Cell[][] {
  return [
    ['Cómo actualizar pagos con este archivo'],
    [],
    [`1. Edita la hoja "${INSTALLMENTS_SHEET}": tiene las cuotas impagas, las de ${monthName} y las que el plan cobra y aún no se emiten.`],
    ['2. Guarda el archivo como Excel (.xlsx).'],
    ['3. En Apex, ve a Cobros → Más → Importar pagos y súbelo. Verás un resumen de los cambios antes de aplicarlos; nada cambia hasta que confirmes.'],
    [],
    ['Qué puedes hacer'],
    ['• Registrar un pago: cambia el Estado a "Pagada" y escribe la Fecha de pago y el Medio de pago. Si pagó otro monto (descuento), cambia el Monto.'],
    ['   Si dejas la Fecha de pago vacía se usa la fecha de hoy; si dejas el Medio vacío queda como "Manual". No hace falta subir comprobante.'],
    ['• Cambiar el monto o el vencimiento de una cuota impaga: edita Monto o Vencimiento.'],
    ['• Condonar una cuota impaga: cambia el Estado a "Condonada" y, si quieres, escribe el motivo en "Nota (se agrega)".'],
    ['• Corregir un pago ya registrado: edita su Fecha de pago, Monto o Medio de pago.'],
    ['• Agregar un cobro (polera, inscripción, etc.): agrega una fila al final con el ID vacío y completa RUT o Email del alumno, Concepto, Vencimiento, Monto y Estado (Pendiente o Pagada).'],
    ['• Agregar una nota: escríbela en "Nota (se agrega)"; se suma a las notas de la cuota.'],
    [],
    ['Qué no se puede'],
    ['• Deshacer un pago ya registrado: eso se hace desde el panel.'],
    ['• Cambiar la columna "ID Apex" ni los datos del alumno de una fila existente.'],
    ['• Editar una cuota "Sin emitir": solo se puede marcar como "Pagada" (se emite sola en su fecha de cobro).'],
    [],
    ['Valores válidos'],
    ['Estado: Pendiente, Vencida, Pagada, Condonada o Sin emitir.'],
    ['Medio de pago: Efectivo, Transferencia, Tarjeta, Manual u Otro.'],
    ['Fechas como dd-mm-aaaa (por ejemplo 08-12-2026). Montos en pesos, sin decimales.'],
    [],
    ['Si el archivo tiene errores, Apex no aplica nada y te muestra cada problema con su número de fila.'],
  ]
}
