export type FinanceTab = 'overview' | 'expenses' | 'coaches' | 'suppliers' | 'projection'

export const FINANCE_TABS: { key: FinanceTab; label: string }[] = [
  { key: 'overview', label: 'Resumen' },
  { key: 'expenses', label: 'Gastos' },
  { key: 'coaches', label: 'Sueldos' },
  { key: 'suppliers', label: 'Proveedores' },
  { key: 'projection', label: 'Proyección' },
]

/** Lo que viaja en la dirección de Finanzas. */
export type FinanceParams = Partial<Record<
  'tab' | 'month' | 'search' | 'category' | 'amountMin' | 'amountMax' | 'dateFrom' | 'dateTo' | 'page',
  string
>>

/** Dirección de Finanzas con esos datos. Lo vacío no se escribe. */
export function financesHref(params: FinanceParams): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value)
  const text = query.toString()
  return `/dashboard/finances${text && `?${text}`}`
}
