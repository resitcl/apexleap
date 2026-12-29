/** Lo que se puede ver en Cobros; viaja en la dirección como `?status=`. */
export type PaymentView = 'open' | 'overdue' | 'validate' | 'paid' | 'unbilled' | 'all'

export interface PaymentFilters {
  status: PaymentView
  /** Nombre, correo, teléfono o RUT de quien paga. */
  search: string
  /** Llega desde la ficha de una persona. */
  athleteId: string
  paymentMethod: string
  concept: string
  /** Vencimiento, desde y hasta. */
  from: string
  to: string
  /** Fecha de pago, desde y hasta. */
  paidFrom: string
  paidTo: string
  amountMin: string
  amountMax: string
}

export type PaymentParams = Partial<Record<keyof PaymentFilters | 'page', string>>

const VIEWS: string[] = ['open', 'overdue', 'validate', 'paid', 'unbilled', 'all'] satisfies PaymentView[]

export function readPaymentFilters(params: PaymentParams): PaymentFilters {
  const value = (key: keyof PaymentFilters) => params[key] ?? ''
  const asked = value('status')
  // Solo lo pagado tiene fecha de pago: pedir un rango es pedir los pagados.
  const status = value('paidFrom') || value('paidTo') ? 'paid'
    // El correo «Nuevo pago por validar» enlaza con `pending`.
    : asked === 'pending' ? 'validate'
    : VIEWS.includes(asked) ? asked as PaymentView
    : value('athleteId') ? 'all' : 'open'
  return {
    status,
    search: value('search'),
    athleteId: value('athleteId'),
    paymentMethod: value('paymentMethod'),
    concept: value('concept'),
    from: value('from'),
    to: value('to'),
    paidFrom: value('paidFrom'),
    paidTo: value('paidTo'),
    amountMin: value('amountMin'),
    amountMax: value('amountMax'),
  }
}

/** Cuántos filtros del panel están en uso; un rango cuenta como uno. */
export function countPaymentFields(filters: PaymentFilters): number {
  return [
    filters.paymentMethod,
    filters.concept,
    filters.from || filters.to,
    filters.paidFrom || filters.paidTo,
    filters.amountMin || filters.amountMax,
  ].filter(Boolean).length
}

/** Dirección de Cobros con esos filtros. Lo vacío no se escribe, ni tampoco la vista de entrada. */
export function paymentsHref(filters: PaymentParams): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value && !(key === 'status' && value === 'open' && !filters.athleteId)) query.set(key, value)
  }
  const text = query.toString()
  return `/dashboard/payments${text && `?${text}`}`
}
