export const dynamic = "force-dynamic"

import type { ReactNode } from "react"
import Link from "next/link"
import { ExpenseList } from "@/components/finances/ExpenseList"
import { NewExpenseButton } from "@/components/finances/ExpenseDialog"
import { ExportCoachesButton } from "@/components/finances/ExportCoachesButton"
import { ExportExpensesButton } from "@/components/finances/ExportExpensesButton"
import { FinanceViews } from "@/components/finances/FinanceViews"
import { FinancialProjection } from "@/components/finances/FinancialProjection"
import { MonthPicker } from "@/components/finances/MonthPicker"
import { Overview } from "@/components/finances/Overview"
import { PeopleList } from "@/components/finances/PeopleList"
import { NewPersonButton } from "@/components/finances/PersonDialog"
import { NewSupplierButton } from "@/components/finances/SupplierDialog"
import { SupplierList } from "@/components/finances/SupplierList"
import { FINANCE_TABS, financesHref, type FinanceParams, type FinanceTab } from "@/components/finances/filters"
import { isMonth, monthName, shiftMonth } from "@/components/finances/months"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { Callout, Page } from "@/components/ui/page-kit"
import { requireClubCapabilityPage } from "@/lib/actions/club-context"
import { getCoaches, getExpectedMonthIncome, getExpenses, getFinanceSummary, getMonthlyFinanceChart } from "@/lib/actions/finances"
import { getSubscriptionStats } from "@/lib/actions/subscriptions"
import { getSuppliers } from "@/lib/actions/suppliers"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay } from "@/lib/format"

export const metadata = { title: "Balance" }

const PAGE_SIZE = 25

/** Lo que pinta cada vista: sus botones del encabezado y su contenido. */
interface View {
  actions?: ReactNode
  more?: ReactNode
  body: ReactNode
}

export default async function FinancesPage({ searchParams }: { searchParams: Promise<FinanceParams> }) {
  await requireClubCapabilityPage('finances')
  const params = await searchParams
  const currentMonth = todayYmd(await getClubTimeZone()).slice(0, 7)
  const month = isMonth(params.month) ? params.month : currentMonth
  const tab = FINANCE_TABS.find((t) => t.key === params.tab)?.key ?? 'overview'

  const load: Record<FinanceTab, () => Promise<View>> = {
    overview: () => overview(month, currentMonth),
    expenses: () => expenses(month, params),
    coaches: () => people(currentMonth),
    suppliers,
    projection: () => projection(currentMonth),
  }
  const view = await load[tab]().catch(() => null)

  return (
    <Page>
      <PageHeader more={view?.more} actions={view?.actions} />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <FinanceViews tab={tab} month={params.month} />
        {/* Las otras vistas no dependen del mes que se mira. */}
        {(tab === 'overview' || tab === 'expenses') && <MonthPicker month={month} current={currentMonth} />}
      </div>
      {view ? view.body : (
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href={financesHref(params)}>Reintentar</Link></Button>}>
          No pudimos cargar las finanzas del club.
        </Callout>
      )}
    </Page>
  )
}

async function overview(month: string, currentMonth: string): Promise<View> {
  const [summary, previous, expected, history, monthExpenses, register] = await Promise.all([
    getFinanceSummary(month),
    getFinanceSummary(shiftMonth(month, -1)),
    getExpectedMonthIncome(month),
    getMonthlyFinanceChart(6),
    getExpenses({ month, limit: null }),
    registerExpense(),
  ])
  return {
    actions: register,
    body: (
      <Overview
        month={month}
        currentMonth={currentMonth}
        summary={summary}
        previous={previous}
        expected={expected}
        history={history.map((m) => ({ ...m, label: m.label.replace('.', '') }))}
        expenses={monthExpenses.expenses}
      />
    ),
  }
}

async function expenses(month: string, params: FinanceParams): Promise<View> {
  const { search, category, amountMin, amountMax, dateFrom, dateTo } = params
  const [{ expenses: all }, register] = await Promise.all([
    getExpenses({
      month,
      search: search || undefined,
      category: category || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      amountMin: toNumber(amountMin),
      amountMax: toNumber(amountMax),
      limit: null,
    }),
    registerExpense(),
  ])
  const lastPage = Math.max(1, Math.ceil(all.length / PAGE_SIZE))
  const page = Math.min(Math.max(1, Number(params.page) || 1), lastPage)
  return {
    actions: register,
    more: all.length > 0 && <ExportExpensesButton expenses={all} month={month} />,
    body: (
      <ExpenseList
        month={month}
        filters={{ search, category, amountMin, amountMax, dateFrom, dateTo }}
        expenses={all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        total={all.length}
        amount={all.reduce((sum, e) => sum + Number(e.amount), 0)}
        page={page}
        pageSize={PAGE_SIZE}
        register={register}
      />
    ),
  }
}

async function people(currentMonth: string): Promise<View> {
  const [coaches, monthExpenses] = await Promise.all([getCoaches(), getExpenses({ month: currentMonth, limit: null })])
  return {
    actions: <NewPersonButton />,
    more: coaches.length > 0 && <ExportCoachesButton people={coaches} />,
    body: <PeopleList people={coaches} expenses={monthExpenses.expenses} month={monthName(currentMonth)} />,
  }
}

async function suppliers(): Promise<View> {
  return {
    actions: <NewSupplierButton />,
    body: <SupplierList suppliers={await getSuppliers({ activeOnly: false })} />,
  }
}

async function projection(currentMonth: string): Promise<View> {
  const [history, summary, coaches, subscriptions] = await Promise.all([
    getMonthlyFinanceChart(6),
    getFinanceSummary(currentMonth),
    getCoaches(),
    getSubscriptionStats(),
  ])
  const fixedSalaries = coaches
    .filter((c) => c.salary_type === 'fixed' && c.salary_amount)
    .reduce((sum, c) => sum + Number(c.salary_amount), 0)
  return {
    body: (
      <FinancialProjection
        historicalData={history}
        currentMonthIncome={summary.totalIncome}
        currentMonthExpenses={summary.totalExpenses}
        fixedMonthlyExpenses={fixedSalaries + (summary.byCategory.rent ?? 0)}
        activeSubscriptions={subscriptions.active}
        avgSubscriptionValue={subscriptions.active > 0 ? Math.round(subscriptions.mrr / subscriptions.active) : 0}
        monthLabels={Array.from({ length: 12 }, (_, i) => formatDay(`${shiftMonth(currentMonth, i + 1)}-01`, { month: 'short', year: '2-digit' }))}
      />
    ),
  }
}

async function registerExpense() {
  const active = await getSuppliers({ activeOnly: true })
  return <NewExpenseButton suppliers={active.map((s) => ({ id: s.id, name: s.name }))} />
}

function toNumber(value: string | undefined): number | undefined {
  const number = value ? Number(value) : NaN
  return Number.isNaN(number) ? undefined : number
}
