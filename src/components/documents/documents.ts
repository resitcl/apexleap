import { addDaysYmd } from '@/lib/billing-utils'

/** Un documento, tal como lo entrega `getDocuments`. */
export interface ClubDocument {
  id: string
  name: string
  category: string
  status: string
  file_url: string | null
  expiry_date: string | null
  notes: string | null
  athletes: { id: string; name: string } | null
}

export const DOCUMENT_CATEGORIES = [
  { value: 'medical', label: 'Ficha médica' },
  { value: 'authorization', label: 'Autorización' },
  { value: 'institutional', label: 'Institucional' },
  { value: 'other', label: 'Otro' },
]

export const DOCUMENT_STATUSES = [
  { value: 'pending', label: 'Por revisar' },
  { value: 'approved', label: 'Aprobado' },
  { value: 'expired', label: 'Vencido' },
  { value: 'rejected', label: 'Rechazado' },
]

export const categoryLabel = (value: string) => DOCUMENT_CATEGORIES.find((c) => c.value === value)?.label ?? 'Otro'
export const statusLabel = (value: string) => DOCUMENT_STATUSES.find((s) => s.value === value)?.label ?? 'Por revisar'

/** Está vencido si alguien lo marcó así o si ya pasó su fecha. */
export const isExpired = (doc: ClubDocument, today: string) =>
  doc.status === 'expired' || (!!doc.expiry_date && doc.expiry_date < today)

/** Vence entre hoy y los próximos `days` días. */
export const isExpiring = (doc: ClubDocument, today: string, days: number) =>
  !isExpired(doc, today) && !!doc.expiry_date && doc.expiry_date <= addDaysYmd(today, days)
