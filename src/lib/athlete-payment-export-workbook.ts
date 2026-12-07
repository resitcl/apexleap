/**
 * Arma el Excel "Estado de pagos" (hojas Alumnos y Resumen) a partir de los alumnos ya leídos.
 * Separado de la ruta para poder generarlo y revisarlo sin base de datos ni sesión.
 */

import * as XLSX from 'xlsx'
import { nowInTimeZone } from '@/lib/billing-utils'
import { paymentMethodLabel } from '@/lib/payment-methods'
import { ATHLETE_PAYMENT_STATUSES, ATHLETE_PAYMENT_STATUS_META } from '@/lib/payment-status'
import {
  buildAthletePaymentSnapshot,
  MONTH_CHARGE_LABELS,
  type AthletePaymentSnapshot,
  type ExportAthleteRow,
} from '@/lib/athlete-payment-export'

export type PaymentStatusExportAthlete = ExportAthleteRow & {
  name: string
  email: string | null
  phone: string | null
  document_number: string | null
  category: string | null
}

const MONEY_FMT = '"$"#,##0'
const DATE_FMT = 'dd-mm-yyyy'
/** Día 0 del calendario de Excel (1899-12-30), en ms UTC. */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)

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
      ATHLETE_PAYMENT_STATUS_META[s.status].label,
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
    ['Club', clubName],
    ['Mes', monthLabel],
    ['Generado', `${generatedAt} (hora del club)`],
    ['Alumnos activos', rows.length],
    [],
    ['Estado de pago', 'Alumnos'],
    ...ATHLETE_PAYMENT_STATUSES.map((st) => [
      ATHLETE_PAYMENT_STATUS_META[st].label,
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

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, listSheet, 'Alumnos')
  XLSX.utils.book_append_sheet(wb, sheetFrom(summaryRows, [32, 24]), 'Resumen')
  return wb
}
