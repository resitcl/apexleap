'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Callout, chipClass, DataList, EmptyState, FilterRow, Panel, StatStrip } from '@/components/ui/page-kit'
import { formatMoney } from '@/lib/format'
import { financesHref } from './filters'
import { MonthTable } from './MonthTable'

/** Lo que se supone que suben los gastos cada mes, por inflación. */
const EXPENSES_GROWTH = 1.005

interface Props {
  historicalData: { label: string; income: number; expenses: number }[]
  currentMonthIncome: number
  currentMonthExpenses: number
  /** Arriendo y sueldos fijos: lo que se gasta aunque no haya nada registrado. */
  fixedMonthlyExpenses: number
  activeSubscriptions: number
  avgSubscriptionValue: number
  /** Los próximos 12 meses, ya escritos: «ene 27». */
  monthLabels: string[]
}

/** Cómo vendrían los próximos meses si todo sigue como hasta ahora. */
export function FinancialProjection({
  historicalData,
  currentMonthIncome,
  currentMonthExpenses,
  fixedMonthlyExpenses,
  activeSubscriptions,
  avgSubscriptionValue,
  monthLabels,
}: Props) {
  const [months, setMonths] = useState(6)

  const income = average(historicalData.map((m) => m.income)) ?? (currentMonthIncome || avgSubscriptionValue * activeSubscriptions)
  const expenses = average(historicalData.map((m) => m.expenses)) ?? (currentMonthExpenses || fixedMonthlyExpenses)
  const trend = incomeTrend(historicalData)

  if (income === 0 && expenses === 0) {
    return (
      <EmptyState
        title="Todavía no hay con qué proyectar"
        description="Cuando el club tenga pagos y gastos registrados, verás aquí cómo vendrían los próximos meses."
      />
    )
  }

  const rows = monthLabels.slice(0, months).map((label, i) => ({
    label,
    income: Math.round(income * Math.pow(1 + trend, i + 1)),
    expenses: Math.round(expenses * Math.pow(EXPENSES_GROWTH, i + 1)),
  }))
  // Lo que se junta hasta cada mes.
  const upTo = (i: number) => rows.slice(0, i + 1).reduce((sum, m) => sum + m.income - m.expenses, 0)
  const totalIncome = rows.reduce((sum, m) => sum + m.income, 0)
  const totalExpenses = rows.reduce((sum, m) => sum + m.expenses, 0)
  const negative = rows.filter((m) => m.income < m.expenses).length
  const risk = riskOf(income / expenses, negative, months)

  return (
    <>
      <FilterRow label="Cuántos meses proyectar">
        {[3, 6, 12].map((n) => (
          <button key={n} type="button" aria-pressed={months === n} onClick={() => setMonths(n)} className={chipClass(months === n)}>
            {n} meses
          </button>
        ))}
      </FilterRow>

      <StatStrip
        label={`Estimación a ${months} meses`}
        stats={[
          { label: 'Ingresos estimados', value: formatMoney(totalIncome) },
          { label: 'Gastos estimados', value: formatMoney(totalExpenses) },
          {
            label: 'Balance estimado',
            value: formatMoney(totalIncome - totalExpenses),
            tone: totalIncome < totalExpenses ? 'danger' : undefined,
          },
        ]}
      />

      {risk && (
        <Callout
          tone={risk === 'high' ? 'danger' : 'warning'}
          action={<Button asChild variant="outline"><Link href={financesHref({ tab: 'expenses' })}>Revisar gastos</Link></Button>}
        >
          {negative === 0 && 'A este ritmo, lo que entra apenas supera a lo que se gasta.'}
          {negative > 0 && negative < months && `A este ritmo, en ${negative} de los próximos ${months} meses se gastaría más de lo que entra.`}
          {negative === months && 'A este ritmo, todos los meses se gastaría más de lo que entra.'}
        </Callout>
      )}

      <Panel title="Mes a mes" flush>
        <div className="border-t border-row">
          <MonthTable
            bars={['Ingresos', 'Gastos']}
            figures={['Balance', 'Acumulado']}
            rows={rows.map((m, i) => ({ label: m.label, bars: [m.income, m.expenses], figures: [m.income - m.expenses, upTo(i)] }))}
            total={[totalIncome, totalExpenses, totalIncome - totalExpenses, null]}
          />
        </div>
      </Panel>

      <Panel title="De dónde sale esta estimación">
        <DataList
          className="max-w-xl"
          items={[
            { label: 'Ingreso promedio de los últimos meses', value: formatMoney(income) },
            { label: 'Cómo vienen los ingresos', value: trend === 0 ? 'sin cambios' : `${trend > 0 ? 'suben' : 'bajan'} ${percent(Math.abs(trend))} al mes` },
            { label: 'Gasto promedio de los últimos meses', value: formatMoney(expenses) },
            { label: 'Alza de los gastos', value: `${percent(EXPENSES_GROWTH - 1)} al mes` },
          ]}
        />
        <p className="mt-4 text-xs text-subtle-foreground">Es una estimación con los últimos 6 meses: lo que pase de verdad puede ser distinto.</p>
      </Panel>
    </>
  )
}

const percent = (share: number) => `${(share * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 })}%`

/** Promedio de los meses que tuvieron movimiento, o `null` si no hubo ninguno. */
function average(values: number[]): number | null {
  const used = values.filter((v) => v > 0)
  return used.length > 0 ? Math.round(used.reduce((sum, v) => sum + v, 0) / used.length) : null
}

/** Cuánto cambian los ingresos por mes según los últimos tres, con un tope de 10% hacia cualquier lado. */
function incomeTrend(history: { income: number }[]): number {
  const [first, , last] = history.slice(-3)
  if (history.length < 3 || first.income === 0) return 0
  const growth = (last.income - first.income) / first.income
  return Math.min(Math.max(growth / 2, -0.1), 0.1)
}

function riskOf(ratio: number, negativeMonths: number, months: number): 'high' | 'medium' | null {
  if (ratio < 1 || negativeMonths > months / 2) return 'high'
  if (ratio < 1.2 || negativeMonths > 2) return 'medium'
  return null
}
