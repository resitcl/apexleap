/**
 * Formato de la hoja "Cuotas" del Excel de estado de pagos. Lo comparten la exportación (que la
 * escribe) y la importación (que la lee y valida): cambiar un encabezado aquí cambia los dos lados.
 *
 * Todo es puro (sin base de datos) para poder probarlo con archivos de ejemplo.
 */

import { ONLINE_GATEWAY_IDS, paymentMethodLabel } from '@/lib/payment-methods'

export const INSTALLMENTS_SHEET = 'Cuotas'
/** Hoja oculta con el club y la versión de cada cuota al momento de exportar. */
export const CONTROL_SHEET = '_apex'

export type ImportColumnKey =
  | 'athlete'
  | 'document'
  | 'email'
  | 'concept'
  | 'plan'
  | 'dueDate'
  | 'amount'
  | 'status'
  | 'paidAt'
  | 'method'
  | 'note'
  | 'id'

export interface ImportColumn {
  key: ImportColumnKey
  header: string
  /** Sin esta columna el archivo no se puede leer. */
  required: boolean
  width: number
  /** Otros nombres aceptados para el encabezado (ya normalizados). */
  aliases?: string[]
}

export const INSTALLMENT_COLUMNS: ImportColumn[] = [
  { key: 'athlete', header: 'Alumno', required: false, width: 28, aliases: ['nombre'] },
  { key: 'document', header: 'RUT / Documento', required: true, width: 14, aliases: ['rut', 'documento'] },
  { key: 'email', header: 'Email', required: true, width: 28, aliases: ['correo', 'e-mail'] },
  { key: 'concept', header: 'Concepto', required: true, width: 30 },
  { key: 'plan', header: 'Plan', required: false, width: 20 },
  { key: 'dueDate', header: 'Vencimiento', required: true, width: 13 },
  { key: 'amount', header: 'Monto', required: true, width: 12 },
  { key: 'status', header: 'Estado', required: true, width: 13 },
  { key: 'paidAt', header: 'Fecha de pago', required: true, width: 13 },
  { key: 'method', header: 'Medio de pago', required: true, width: 15, aliases: ['medio'] },
  { key: 'note', header: 'Nota (se agrega)', required: false, width: 30, aliases: ['notas'] },
  { key: 'id', header: 'ID Apex (no modificar)', required: true, width: 46, aliases: ['id'] },
]

// ─────────────────────────────────────────────────────────────
// Estado de la cuota en el archivo
// ─────────────────────────────────────────────────────────────

/** Pendiente y Vencida son lo mismo para la importación: una cuota impaga (la fecha decide cuál). */
export type FileStatus = 'pending' | 'overdue' | 'paid' | 'waived' | 'unissued'

export const FILE_STATUS_LABELS: Record<FileStatus, string> = {
  pending: 'Pendiente',
  overdue: 'Vencida',
  paid: 'Pagada',
  waived: 'Condonada',
  unissued: 'Sin emitir',
}

const STATUS_INPUTS: Record<string, FileStatus> = {
  pendiente: 'pending',
  'por pagar': 'pending',
  vencida: 'overdue',
  vencido: 'overdue',
  atrasada: 'overdue',
  pagada: 'paid',
  pagado: 'paid',
  condonada: 'waived',
  condonado: 'waived',
  'sin emitir': 'unissued',
  programada: 'unissued',
  'programada sin emitir': 'unissued',
}

/** null = celda vacía; 'invalid' = texto que no es un estado. */
export function parseFileStatus(v: unknown): FileStatus | null | 'invalid' {
  const s = normalizeText(cellText(v)).replace(/[()]/g, '').replace(/\s+/g, ' ').trim()
  if (!s) return null
  return STATUS_INPUTS[s] ?? 'invalid'
}

// ─────────────────────────────────────────────────────────────
// Medio de pago
// ─────────────────────────────────────────────────────────────

/** Medios que se pueden registrar a mano desde el Excel (las pasarelas se confirman solas). */
export const MANUAL_METHODS = ['cash', 'transfer', 'card', 'manual', 'other'] as const
export type ManualMethod = (typeof MANUAL_METHODS)[number]

const METHOD_INPUTS: Record<string, string> = {
  efectivo: 'cash',
  cash: 'cash',
  transferencia: 'transfer',
  'transferencia bancaria': 'transfer',
  transfer: 'transfer',
  tarjeta: 'card',
  card: 'card',
  'tarjeta de credito': 'card',
  'tarjeta de debito': 'card',
  manual: 'manual',
  otro: 'other',
  other: 'other',
  flow: 'flow',
  webpay: 'webpay',
  mercadopago: 'mercadopago',
  'mercado pago': 'mercadopago',
  khipu: 'khipu',
}

export type ParsedMethod =
  | { ok: true; method: string | null; gateway: boolean }
  | { ok: false }

export function parseFileMethod(v: unknown): ParsedMethod {
  const s = normalizeText(cellText(v))
  if (!s) return { ok: true, method: null, gateway: false }
  const method = METHOD_INPUTS[s]
  if (!method) return { ok: false }
  return { ok: true, method, gateway: isGatewayMethod(method) }
}

export function isGatewayMethod(method: string | null | undefined): boolean {
  return !!method && (ONLINE_GATEWAY_IDS as readonly string[]).includes(method)
}

export function methodLabel(method: string | null | undefined): string {
  return paymentMethodLabel(method)
}

// ─────────────────────────────────────────────────────────────
// Celdas: texto, fechas y montos
// ─────────────────────────────────────────────────────────────

/** Día 0 del calendario de Excel (1899-12-30), en ms UTC. */
export const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)

export function cellText(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10)
  return String(v).replace(/ /g, ' ').trim()
}

/** Minúsculas, sin tildes y sin espacios repetidos: para comparar encabezados y valores. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Encabezado comparable: sin el texto entre paréntesis ("ID Apex (no modificar)" → "id apex"). */
export function normalizeHeader(s: string): string {
  return normalizeText(s.replace(/\([^)]*\)/g, ' '))
}

/** RUT o documento comparable: sin puntos, guiones, espacios ni ceros a la izquierda. */
export function normalizeDocument(s: string | null | undefined): string {
  return (s ?? '').toUpperCase().replace(/[.\-\s]/g, '').replace(/^0+/, '')
}

export function normalizeEmail(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase()
}

function validYmd(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * Fecha de una celda → YYYY-MM-DD. Acepta fechas reales de Excel (número de serie) y texto
 * dd-mm-aaaa, dd/mm/aaaa, dd-mm-aa o aaaa-mm-dd. `ymd: null` = celda vacía.
 */
export function parseCellDate(v: unknown): { ok: true; ymd: string | null } | { ok: false } {
  if (v === null || v === undefined || v === '') return { ok: true, ymd: null }
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 1) return { ok: false }
    const d = new Date(EXCEL_EPOCH_MS + Math.floor(v) * 86_400_000)
    const ymd = validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
    return ymd ? { ok: true, ymd } : { ok: false }
  }
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return { ok: false }
    const ymd = validYmd(v.getFullYear(), v.getMonth() + 1, v.getDate())
    return ymd ? { ok: true, ymd } : { ok: false }
  }
  const s = cellText(v)
  if (!s) return { ok: true, ymd: null }
  let m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s)
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    const ymd = validYmd(y, Number(m[2]), Number(m[1]))
    return ymd ? { ok: true, ymd } : { ok: false }
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s)
  if (m) {
    const ymd = validYmd(Number(m[1]), Number(m[2]), Number(m[3]))
    return ymd ? { ok: true, ymd } : { ok: false }
  }
  return { ok: false }
}

/**
 * Monto en pesos de una celda. Acepta números y texto como "$35.000", "35000" o "35.000,50"
 * (se redondea a pesos). `value: null` = celda vacía.
 */
export function parseCellMoney(v: unknown): { ok: true; value: number | null } | { ok: false } {
  if (v === null || v === undefined || v === '') return { ok: true, value: null }
  if (typeof v === 'number') return Number.isFinite(v) ? { ok: true, value: Math.round(v) } : { ok: false }
  const s = cellText(v).replace(/\$|clp/gi, '').replace(/\s/g, '')
  if (!s) return { ok: true, value: null }
  let n: number
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) n = Number(s.replace(/\./g, '').replace(',', '.'))
  else if (/^-?\d+(,\d+)?$/.test(s)) n = Number(s.replace(',', '.'))
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) n = Number(s.replace(/,/g, ''))
  else if (/^-?\d+(\.\d+)?$/.test(s)) n = Number(s)
  else return { ok: false }
  return Number.isFinite(n) ? { ok: true, value: Math.round(n) } : { ok: false }
}

// ─────────────────────────────────────────────────────────────
// Presentación (resumen y mensajes)
// ─────────────────────────────────────────────────────────────

export function formatClp(n: number): string {
  return `$${Math.round(n).toLocaleString('es-CL')}`
}

/** YYYY-MM-DD → dd-mm-aaaa. */
export function formatYmd(ymd: string | null | undefined): string {
  if (!ymd) return '—'
  const [y, m, d] = ymd.slice(0, 10).split('-')
  return `${d}-${m}-${y}`
}

/** ID de una cuota que el plan ya debería cobrar pero que todavía no existe en `payments`. */
export function unissuedRowId(subscriptionId: string, dueYmd: string): string {
  return `PROG-${subscriptionId}-${dueYmd.replace(/-/g, '')}`
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const UUID_RE = new RegExp(`^${UUID}$`, 'i')
const UNISSUED_RE = new RegExp(`^PROG-(${UUID})-(\\d{4})(\\d{2})(\\d{2})$`, 'i')

export type ParsedRowId =
  | { kind: 'new' }
  | { kind: 'payment'; paymentId: string }
  | { kind: 'unissued'; subscriptionId: string; dueYmd: string }
  | { kind: 'invalid' }

export function parseRowId(v: unknown): ParsedRowId {
  const s = cellText(v)
  if (!s) return { kind: 'new' }
  if (UUID_RE.test(s)) return { kind: 'payment', paymentId: s.toLowerCase() }
  const m = UNISSUED_RE.exec(s)
  if (m) {
    const ymd = validYmd(Number(m[2]), Number(m[3]), Number(m[4]))
    if (ymd) return { kind: 'unissued', subscriptionId: m[1].toLowerCase(), dueYmd: ymd }
  }
  return { kind: 'invalid' }
}
