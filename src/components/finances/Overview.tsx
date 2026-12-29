import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { EmptyState, Panel, rowClass, StatStrip } from '@/components/ui/page-kit'
import type { getExpectedMonthIncome, getExpenses, getFinanceSummary } from '@/lib/actions/finances'
import { formatDay, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import { financesHref } from './filters'
import { expenseCategoryLabel } from './labels'
import { MonthTable } from './MonthTable'
import { ShareRow } from './ShareRow'
import { monthName, shiftMonth } from './months'

type Summary = Awaited<ReturnType<typeof getFinanceSummary>>

/** Cómo va el mes: cifras, los últimos seis meses y en qué se gastó. */
export function Overview({ month, currentMonth, summary, previous, expected, history, expenses }: {
  month: string
  currentMonth: string
  summary: Summary
  previous: Summary
  expected: Awaited<ReturnType<typeof getExpectedMonthIncome>>
  history: { label: string; income: number; expenses: number }[]
  expenses: Awaited<ReturnType<typeof getExpenses>>['expenses']
}) {
  const before = monthName(shiftMonth(month, -1))
  // Un mes a medias se compara contra uno completo: hay que decirlo.
  const reference = month === currentMonth ? `todo ${before}` : before
  const categories = Object.entries(summary.byCategory).sort(([, a], [, b]) => b - a)
  const highest = [...expenses].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 3)

  return (
    <>
      <StatStrip
        stats={[
          { label: 'Cobrado', value: formatMoney(summary.totalIncome), hint: change(summary.totalIncome, previous.totalIncome, reference) },
          { label: 'Gastos', value: formatMoney(summary.totalExpenses), hint: change(summary.totalExpenses, previous.totalExpenses, reference) },
          {
            label: 'Balance',
            value: formatMoney(summary.netBalance),
            hint: 'cobrado menos gastos',
            tone: summary.netBalance < 0 ? 'danger' : undefined,
          },
          {
            label: 'Por cobrar',
            value: formatMoney(summary.pendingIncome),
            hint: [
              summary.overdueIncome > 0 && (summary.overdueIncome < summary.pendingIncome ? `${formatMoney(summary.overdueIncome)} ya venció` : 'todo vencido'),
              expected.fromSubscriptions > 0 && `${formatMoney(expected.fromSubscriptions)} más por renovaciones`,
            ].filter(Boolean).join(', ') || `cuotas que vencen en ${monthName(month)}`,
            tone: summary.overdueIncome > 0 ? 'warning' : undefined,
            href: summary.overdueIncome > 0 ? '/dashboard/payments?status=overdue' : undefined,
          },
        ]}
      />

      {history.every((m) => m.income === 0 && m.expenses === 0) ? (
        <EmptyState
          title="Todavía no hay movimientos"
          description="Con los primeros pagos y gastos verás aquí cuánto entra y cuánto sale del club cada mes."
        />
      ) : (
        <Panel title="Últimos 6 meses" flush>
          <div className="border-t border-row">
            <MonthTable
              bars={['Cobrado', 'Gastos']}
              figures={['Balance']}
              rows={history.map((m) => ({ label: m.label, bars: [m.income, m.expenses], figures: [m.income - m.expenses] }))}
              inProgress
            />
          </div>
        </Panel>
      )}

      {expenses.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <Panel title="Gastos por categoría" flush>
            <ul>
              {categories.map(([category, amount]) => (
                <ShareRow
                  key={category}
                  label={expenseCategoryLabel(category)}
                  amount={amount}
                  total={summary.totalExpenses}
                  href={financesHref({ tab: 'expenses', month, category })}
                />
              ))}
            </ul>
          </Panel>

          <Panel
            title="Gastos más altos"
            aside={<Button asChild variant="ghost" size="sm"><Link href={financesHref({ tab: 'expenses', month })}>Ver todos</Link></Button>}
            flush
          >
            <ul>
              {highest.map((expense) => (
                <li key={expense.id} className={cn(rowClass, 'border-t')}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{expense.concept}</span>
                    <span className="block text-muted-foreground">{expenseCategoryLabel(expense.category)}, {formatDay(expense.date)}</span>
                  </span>
                  <span className="font-medium tabular-nums">{formatMoney(expense.amount)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </>
  )
}

/** «12% más que en noviembre». Sin nada en el mes anterior no hay contra qué comparar. */
function change(now: number, before: number, reference: string): string | undefined {
  if (before <= 0) return undefined
  const percent = Math.round(((now - before) / before) * 100)
  if (percent === 0) return `igual que en ${reference}`
  return `${Math.abs(percent).toLocaleString('es-CL')}% ${percent > 0 ? 'más' : 'menos'} que en ${reference}`
}
