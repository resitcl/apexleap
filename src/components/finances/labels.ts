import { SUPPLIER_CATEGORIES } from '@/lib/constants/suppliers'

/** Cómo se llama en pantalla lo que Finanzas guarda con una clave. */

type Option = { value: string; label: string }

export const EXPENSE_CATEGORIES: Option[] = [
  { value: 'rent', label: 'Arriendo' },
  { value: 'salary', label: 'Sueldos' },
  { value: 'supplies', label: 'Insumos' },
  { value: 'maintenance', label: 'Mantención' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'other', label: 'Otros' },
]

export const SALARY_TYPES: Option[] = [
  { value: 'fixed', label: 'Fijo mensual' },
  { value: 'per_session', label: 'Por clase' },
  { value: 'percentage', label: 'Porcentaje de los ingresos' },
]

export const ACCOUNT_TYPES: Option[] = [
  { value: 'corriente', label: 'Cuenta corriente' },
  { value: 'vista', label: 'Cuenta vista' },
  { value: 'ahorro', label: 'Cuenta de ahorro' },
  { value: 'rut', label: 'Cuenta RUT' },
  { value: 'otra', label: 'Otra cuenta' },
]

/** Una clave que no está en la lista se muestra tal cual. */
const labelFrom = (options: Option[]) => (value: string | null | undefined) =>
  options.find((o) => o.value === value)?.label ?? value ?? ''

export const expenseCategoryLabel = labelFrom(EXPENSE_CATEGORIES)
export const salaryTypeLabel = labelFrom(SALARY_TYPES)
export const accountTypeLabel = labelFrom(ACCOUNT_TYPES)
export const supplierCategoryLabel = labelFrom(SUPPLIER_CATEGORIES)

/** Proveedor de un gasto. La relación llega como objeto o como arreglo. */
export function supplierName(related: unknown): string {
  const row = Array.isArray(related) ? related[0] : related
  return (row as { name?: string } | null | undefined)?.name?.trim() ?? ''
}
