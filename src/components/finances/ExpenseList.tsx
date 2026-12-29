import Link from 'next/link'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { FilterRange, ListFilters } from '@/components/ui/list-filters'
import { EmptyState, FilterLink, FilterRow, Pagination } from '@/components/ui/page-kit'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { getExpenses } from '@/lib/actions/finances'
import { formatDay, formatMoney, plural } from '@/lib/format'
import { ExpenseActions } from './ExpenseActions'
import { financesHref, type FinanceParams } from './filters'
import { EXPENSE_CATEGORIES, expenseCategoryLabel, supplierName } from './labels'
import { monthName } from './months'

type Expense = Awaited<ReturnType<typeof getExpenses>>['expenses'][number]

/** Los gastos de un mes, con sus filtros. */
export function ExpenseList({ month, filters, expenses, total, amount, page, pageSize, register }: {
  month: string
  filters: FinanceParams
  /** La página que se muestra. */
  expenses: Expense[]
  /** Cuántos calzan en total y cuánto suman. */
  total: number
  amount: number
  page: number
  pageSize: number
  register: ReactNode
}) {
  const base: FinanceParams = { tab: 'expenses', month }
  const inUse = [filters.dateFrom || filters.dateTo, filters.amountMin || filters.amountMax].filter(Boolean).length
  const filtered = !!(filters.search || filters.category || inUse)
  // Fuera del mes no hay nada que mostrar: el calendario no deja elegirlo.
  const days = { min: `${month}-01`, max: lastDay(month) }

  return (
    <>
      <ListFilters
        searchLabel="Concepto"
        active={inUse}
        chips={
          <FilterRow label="Categoría">
            <FilterLink href={financesHref({ ...base, ...filters, category: '' })} active={!filters.category}>Todos</FilterLink>
            {EXPENSE_CATEGORIES.map((c) => (
              <FilterLink key={c.value} href={financesHref({ ...base, ...filters, category: c.value })} active={filters.category === c.value}>
                {c.label}
              </FilterLink>
            ))}
          </FilterRow>
        }
        fields={
          <>
            <FilterRange
              label="Fecha"
              from={{ name: 'dateFrom', type: 'date', defaultValue: filters.dateFrom, ...days }}
              to={{ name: 'dateTo', type: 'date', defaultValue: filters.dateTo, ...days }}
            />
            <FilterRange
              label="Monto"
              from={{ name: 'amountMin', type: 'number', min: 0, inputMode: 'numeric', placeholder: '$0', defaultValue: filters.amountMin }}
              to={{ name: 'amountMax', type: 'number', min: 0, inputMode: 'numeric', placeholder: 'Sin tope', defaultValue: filters.amountMax }}
            />
          </>
        }
      />

      {expenses.length > 0 ? (
        <>
          <p className="-mb-2 text-muted-foreground">
            {plural(total, 'gasto', 'gastos')}, {formatMoney(amount)} en total
            {filtered && (
              <>
                {' · '}
                <Link href={financesHref(base)} className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
              </>
            )}
          </p>
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader className="max-md:hidden">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Concepto</TableHead>
                  <TableHead className="max-lg:hidden">Categoría</TableHead>
                  <TableHead className="max-lg:hidden">Pagado a</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((expense) => {
                  const category = expenseCategoryLabel(expense.category)
                  const payee = payeeOf(expense)
                  const date = formatDay(expense.date)
                  return (
                    <TableRow key={expense.id}>
                      <TableCell className="w-full max-w-0 pl-4 md:pl-5">
                        <span className="block truncate font-medium" title={expense.concept}>{expense.concept}</span>
                        {/* Lo que en computador va en columnas. */}
                        <span className="block truncate text-muted-foreground lg:hidden">
                          <span className="md:hidden">{date} · </span>{[category, payee].filter(Boolean).join(' · ')}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-lg:hidden">{category}</TableCell>
                      <TableCell className="text-muted-foreground max-lg:hidden">
                        <span className="block max-w-52 truncate" title={payee}>{payee || <span className="text-subtle-foreground">Sin especificar</span>}</span>
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums max-md:hidden">{date}</TableCell>
                      <TableCell className="px-1 text-right font-medium tabular-nums md:px-3">{formatMoney(expense.amount)}</TableCell>
                      <TableCell className="py-1 pr-2 pl-0 md:pr-3">
                        <ExpenseActions expense={expense} receiptUrl={receiptUrl(expense)} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            href={(n) => financesHref({ ...base, ...filters, page: n > 1 ? String(n) : '' })}
            noun="gastos"
          />
        </>
      ) : filtered ? (
        <EmptyState
          title="Ningún gasto coincide"
          description="Prueba con otros datos o quita los filtros."
          action={<Button asChild variant="outline"><Link href={financesHref(base)}>Quitar filtros</Link></Button>}
        />
      ) : (
        <EmptyState
          title={`No hay gastos en ${monthName(month, true)}`}
          description="Registra el arriendo, los sueldos y las compras para saber cuánto le queda al club cada mes."
          action={register}
        />
      )}
    </>
  )
}

function lastDay(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return `${month}-${new Date(year, number, 0).getDate()}`
}

/** A quién se le pagó. El proveedor se agrega solo si es otro nombre. */
function payeeOf(expense: Expense): string {
  const supplier = supplierName(expense.suppliers)
  const person = expense.paid_to?.trim() ?? ''
  return person && supplier && person !== supplier ? `${person} (${supplier})` : person || supplier
}

/** Solo direcciones que se pueden abrir: el campo admite cualquier texto. */
function receiptUrl(expense: Expense): string | null {
  const url = typeof expense.receipt_url === 'string' ? expense.receipt_url.trim() : ''
  return url.startsWith('http') || url.startsWith('/') ? url : null
}
