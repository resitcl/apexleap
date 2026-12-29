export const dynamic = "force-dynamic"

import { requireClubCapabilityPage } from "@/lib/actions/club-context"
import Link from "next/link"
import { Suspense } from "react"
import { getPayments, getNextBillingDateByAthleteIds } from "@/lib/actions/payments"
import { getPaymentMetrics, getMonthlyAthleteCollectionStatus } from "@/lib/actions/billing"
import type { ExpectedMonthDetail } from "@/lib/actions/finances"
import { ONLINE_GATEWAY_IDS, paymentMethodLabel } from "@/lib/payment-methods"
import { paymentRowTone } from "@/lib/payment-status"
import { todayYmd } from "@/lib/billing-utils"
import { getPaymentReminderHistory } from "@/lib/actions/communications"
import { formatReminderAge, type LastReminder } from "@/lib/payment-reminders"
import { MonthlyCollectionPanel } from "@/components/payments/MonthlyCollectionPanel"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, DollarSign, Clock, AlertTriangle, TrendingUp, CreditCard, ArrowUpRight, ChevronLeft, ChevronRight, CalendarClock, Target, Wallet, BarChart3, ArrowDownRight, Activity, Users } from "lucide-react"
import { InfoTooltip } from "@/components/ui/info-tooltip"
import { MobileMoreActions } from "@/components/ui/mobile-more-actions"
import { PaymentsFilter } from "@/components/payments/PaymentsFilter"
import { PaymentRowClient } from "@/components/payments/PaymentRowClient"
import { ExportPaymentsButton } from "@/components/payments/ExportPaymentsButton"
import { ExportPaymentStatusButton } from "@/components/athletes/ExportPaymentStatusButton"
import { ImportPaymentsButton } from "@/components/payments/ImportPaymentsButton"
import { BulkMarkAsPaidButton, type BulkPayableItem } from "@/components/payments/BulkMarkAsPaidButton"
import { SyncOverdueButton } from "@/components/payments/SyncOverdueButton"

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string; from?: string; to?: string; athleteId?: string; search?: string; athleteName?: string; amountMin?: string; amountMax?: string; paymentMethod?: string; paidFrom?: string; paidTo?: string; dueFrom?: string; dueTo?: string }>
}

function formatCurrency(value: number) {
  return `$${Math.round(value).toLocaleString('es-CL')}`
}

export default async function PaymentsPage({ searchParams }: PageProps) {
  await requireClubCapabilityPage('finances')
  const params = await searchParams
  const page = Number(params.page ?? 1)
  const from        = params.from        ?? ""
  const to          = params.to          ?? ""
  const athleteId   = params.athleteId   ?? ""
  const search      = params.search      ?? ""
  const athleteName = params.athleteName ?? ""
  const amountMin      = params.amountMin      ?? ""
  const amountMax      = params.amountMax      ?? ""
  const paymentMethod  = params.paymentMethod  ?? ""
  const paidFrom       = params.paidFrom       ?? ""
  const paidTo         = params.paidTo         ?? ""

  let payments: Awaited<ReturnType<typeof getPayments>>["payments"] = []
  let allPayments: Awaited<ReturnType<typeof getPayments>>["payments"] = []
  let total = 0
  let metrics: Awaited<ReturnType<typeof getPaymentMetrics>> | null = null
  let monthlyCollection: Awaited<ReturnType<typeof getMonthlyAthleteCollectionStatus>> | null = null
  let error: string | null = null
  const nowMs = new Date().getTime()
  const currentMonthIso = new Date(nowMs).toISOString().slice(0, 7)
  let nextBillingByAthlete: Record<string, string | null> = {}
  let reminders: Record<string, LastReminder> = {}

  try {
    const [result, allResult, metricsResult, collectionResult] = await Promise.all([
      getPayments({ status: params.status, page, limit: 25, from: from || undefined, to: to || undefined, athleteId: athleteId || undefined, search: search || undefined, athleteName: athleteName || undefined, amountMin: amountMin ? Number(amountMin) : undefined, amountMax: amountMax ? Number(amountMax) : undefined, paymentMethod: paymentMethod || undefined, paidFrom: paidFrom || undefined, paidTo: paidTo || undefined }),
      getPayments({ status: params.status, from: from || undefined, to: to || undefined, athleteId: athleteId || undefined, search: search || undefined, athleteName: athleteName || undefined, amountMin: amountMin ? Number(amountMin) : undefined, amountMax: amountMax ? Number(amountMax) : undefined, paymentMethod: paymentMethod || undefined, paidFrom: paidFrom || undefined, paidTo: paidTo || undefined }),
      getPaymentMetrics(currentMonthIso),
      getMonthlyAthleteCollectionStatus(currentMonthIso),
    ])
    payments = result.payments
    allPayments = allResult.payments
    total = result.total
    metrics = metricsResult
    monthlyCollection = collectionResult
    nextBillingByAthlete = await getNextBillingDateByAthleteIds(result.payments.map((p) => p.athlete_id))
    // Último cobro enviado a cada alumno de la página. Vacío si la migración 038 no corrió.
    reminders = await getPaymentReminderHistory(result.payments.map((p) => p.athlete_id)).catch(() => ({}))
  } catch (e) {
    error = e instanceof Error ? e.message : 'Error al cargar pagos'
  }

  const dashboard = metrics ?? {
    actualIncome: 0,
    actualIncomeCount: 0,
    projectedIncome: 0,
    projectedIncomeCount: 0,
    expectedFromSubscriptions: 0,
    activeSubscriptionsCount: 0,
    totalOverdue: 0,
    overdueCount: 0,
    overdueOlderThan30Days: 0,
    overdueOlderThan60Days: 0,
    totalPending: 0,
    pendingCount: 0,
    collectionRate: 0,
    previousMonthActual: 0,
    monthOverMonthChange: 0,
    expectedMonthTotal: 0,
    expectedMonthFromScheduled: 0,
    expectedMonthFromSubscriptions: 0,
    expectedMonthDetails: [] as ExpectedMonthDetail[],
    collectionGap: 0,
    pendingTransfersCount: 0,
    overdueThisWeekCount: 0,
    overdueAthletesCount: 0,
    duplicateGroupsCount: 0,
    monthlyTrend: [] as Array<{ key: string; label: string; collected: number; emitted: number; overdue: number }>,
    methodMix: [] as Array<{ method: string; amount: number; count: number; pct: number }>,
    overdueAging: { upTo30Days: 0, from31To60Days: 0, over60Days: 0 },
  }
  const currentMonthLabel = new Date(`${currentMonthIso}-01T12:00:00`).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  // 100 % solo cuando de verdad no falta nada: 99,6 % redondeado también decía "100 %".
  const expectedProgress = dashboard.expectedMonthTotal > 0
    ? Math.min(dashboard.collectionGap > 0 ? 99 : 100, Math.round((dashboard.actualIncome / dashboard.expectedMonthTotal) * 100))
    : 0
  const emittedProgress = dashboard.collectionRate
  const monthlyChart = dashboard.monthlyTrend
  const chartMax = Math.max(...monthlyChart.flatMap((m) => [m.collected, m.emitted, m.overdue]), 1)
  const tableHasFilters = !!(params.status || search || athleteName || from || to || paidFrom || paidTo || amountMin || amountMax || paymentMethod || athleteId)
  const tableSummary = [
    tableHasFilters ? `${allPayments.length} movimientos filtrados` : `${allPayments.length} movimientos en tabla/exportación`,
    search ? `concepto: ${search}` : null,
    athleteName ? `atleta: ${athleteName}` : null,
    params.status ? `estado: ${paymentRowTone(params.status).label}` : null,
  ].filter(Boolean)

  // Duplicate detection
  const keyCounts: Record<string, number> = {}
  const dupKeys = new Set<string>()
  for (const p of allPayments) {
    const aId = (p.athletes as { id: string } | null)?.id ?? p.athlete_id ?? ''
    const month = p.due_date?.slice(0, 7) ?? ''
    const key = `${aId}|${month}`
    keyCounts[key] = (keyCounts[key] ?? 0) + 1
    if (keyCounts[key] > 1) dupKeys.add(key)
  }

  // Confirmables a mano en esta página. Las de pasarela se confirman solas y el servidor las omite.
  const today = todayYmd()
  const bulkPayable: BulkPayableItem[] = payments
    .filter((p) => p.status === 'pending' || p.status === 'overdue')
    .filter((p) => !(ONLINE_GATEWAY_IDS as readonly string[]).includes(p.payment_method ?? ''))
    .map((p) => ({
      id: p.id,
      athleteName: (p.athletes as { name: string } | null)?.name ?? 'Sin alumno',
      concept: p.concept,
      amount: Number(p.amount),
      dueDate: p.due_date,
      overdue: p.status === 'overdue' || (!!p.due_date && p.due_date < today),
    }))

  // Build query string helper
  const makeQs = (overrides: Record<string, string>) => {
    const base: Record<string, string> = {}
    if (params.status)   base.status = params.status
    if (search)          base.search = search
    if (athleteName)     base.athleteName = athleteName
    if (from)            base.from = from
    if (to)              base.to = to
    if (paidFrom)        base.paidFrom = paidFrom
    if (paidTo)          base.paidTo = paidTo
    if (amountMin)       base.amountMin = amountMin
    if (amountMax)       base.amountMax = amountMax
    if (paymentMethod)   base.paymentMethod = paymentMethod
    if (athleteId)       base.athleteId = athleteId
    return new URLSearchParams({ ...base, ...overrides }).toString()
  }

  return (
    // Flex (no space-y) para reordenar en móvil: la tabla y sus filtros suben, la analítica
    // baja. Antes había que scrollear ~15 tarjetas antes de llegar a lo accionable.
    <div className="flex flex-col gap-5 pb-12 pt-1 md:gap-8">

      {/* ═══════════ HEADER ═══════════ */}
      <div className="order-1 flex flex-col gap-4 md:order-none md:gap-6 lg:flex-row items-start lg:items-end justify-between">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <CreditCard className="w-10 h-10 text-primary" />
            <div>
              <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase leading-none text-foreground">
                Pagos
              </h1>
              <p className="mt-2 text-sm md:text-base text-muted-foreground/80 font-medium">
                Tablero de cobranza para {currentMonthLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              {formatCurrency(dashboard.actualIncome)} cobrados este mes
            </Badge>
            <Badge variant="outline" className="rounded-full">
              {formatCurrency(dashboard.expectedMonthTotal)} esperados
            </Badge>
            {dashboard.totalOverdue > 0 && (
              <Badge variant="outline" className="rounded-full border-destructive/30 bg-destructive/5 text-destructive">
                {formatCurrency(dashboard.totalOverdue)} en mora
              </Badge>
            )}
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:gap-3">
          <MobileMoreActions>
            <SyncOverdueButton />
            <ExportPaymentsButton
              payments={allPayments.map((p) => ({
                ...p,
                athletes: p.athletes as { name: string } | null,
                plans: p.plans as { name: string } | null,
              }))}
              filename={`pagos${params.status ? `-${params.status}` : ''}${search ? `-${search}` : ''}`}
            />
            <ExportPaymentStatusButton />
            <ImportPaymentsButton />
          </MobileMoreActions>
          <Link href="/dashboard/payments/new" className="order-first md:order-none">
            <Button className="gap-2 h-11 px-5 rounded-xl font-black uppercase tracking-widest text-xs bg-primary text-primary-foreground shadow-[0_0_15px_rgba(var(--primary),0.25)] hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Registrar Pago
            </Button>
          </Link>
        </div>
      </div>

      {/* Athlete filter banner */}
      {athleteId && (
        <div className="order-2 flex items-center gap-3 p-4 rounded-xl bg-primary/5 border border-primary/20 md:order-none">
          <span className="text-primary font-bold text-sm uppercase tracking-wide">Filtrando pagos por atleta</span>
          <Link href="/dashboard/payments" className="ml-auto text-xs font-bold text-muted-foreground hover:text-foreground underline">
            Ver todos
          </Link>
        </div>
      )}

      {/* ═══════════ KPI GRID ═══════════ */}
      <div className="order-8 grid grid-cols-1 gap-4 md:order-none lg:grid-cols-12">
        <Card className="lg:col-span-4 rounded-2xl border-emerald-500/25 bg-card shadow-sm overflow-hidden relative">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-emerald-500/30" />
          <CardContent className="pt-7 pb-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Cobrado este mes</p>
                <p className="mt-3 text-3xl md:text-4xl font-black tracking-tighter text-emerald-600 dark:text-emerald-400">{formatCurrency(dashboard.actualIncome)}</p>
              </div>
              <DollarSign className="h-6 w-6 text-emerald-500" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground/70">{dashboard.actualIncomeCount} pagos confirmados</span>
              {dashboard.previousMonthActual > 0 && (
                <span className={`inline-flex items-center gap-1 font-bold ${dashboard.monthOverMonthChange >= 0 ? 'text-emerald-500' : 'text-destructive'}`}>
                  {dashboard.monthOverMonthChange >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                  {dashboard.monthOverMonthChange >= 0 ? '+' : ''}{dashboard.monthOverMonthChange}% vs mes anterior
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3 rounded-2xl border-border bg-card shadow-sm">
          <CardContent className="pt-6 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Esperado del mes</p>
                <InfoTooltip side="bottom" width="w-72">
                  <div className="space-y-2 text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-popover-foreground">Falta cobrar este mes</p>
                    {dashboard.expectedMonthDetails.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No queda nada por cobrar este mes. 🎉</p>
                    ) : (
                      <>
                        <ul className="space-y-1">
                          {dashboard.expectedMonthDetails.slice(0, 10).map((d, i) => (
                            <li key={`${d.athleteId ?? 'x'}-${i}`} className="flex items-center justify-between gap-3 text-xs">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${d.source === 'scheduled' ? 'bg-amber-500' : 'bg-sky-500'}`} />
                                <span className="truncate text-popover-foreground">{d.athleteName}</span>
                              </span>
                              <span className="shrink-0 font-semibold text-popover-foreground">{formatCurrency(d.amount)}</span>
                            </li>
                          ))}
                        </ul>
                        {dashboard.expectedMonthDetails.length > 10 && (
                          <p className="text-[11px] text-muted-foreground">
                            +{dashboard.expectedMonthDetails.length - 10} alumno{dashboard.expectedMonthDetails.length - 10 !== 1 ? 's' : ''} más
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-3 border-t border-border pt-1.5 text-xs">
                          <span className="text-muted-foreground">Total por cobrar</span>
                          <span className="font-bold text-popover-foreground">{formatCurrency(dashboard.collectionGap)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Cuota impaga que vence</span>
                          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" />Suscripción por generar</span>
                        </div>
                      </>
                    )}
                  </div>
                </InfoTooltip>
              </div>
              <Target className="h-4 w-4 text-sky-500" />
            </div>
            <p className="text-3xl font-black tracking-tighter text-sky-500">{formatCurrency(dashboard.expectedMonthTotal)}</p>
            <p className="mt-1.5 text-xs text-muted-foreground/60 font-medium">
              Cobrado {formatCurrency(dashboard.actualIncome)} · por cobrar {formatCurrency(dashboard.collectionGap)}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 rounded-2xl border-border bg-card shadow-sm">
          <CardContent className="pt-6 pb-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Brecha del mes</p>
              <Wallet className="h-4 w-4 text-amber-500" />
            </div>
            <p className={`text-3xl font-black tracking-tighter ${dashboard.collectionGap > 0 ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {formatCurrency(dashboard.collectionGap)}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground/60 font-medium">
              {dashboard.collectionGap > 0 ? 'Falta por recaudar este mes' : dashboard.expectedMonthTotal > 0 ? 'Meta mensual cubierta' : 'Sin cobros este mes'}
            </p>
          </CardContent>
        </Card>

        <Card className={`lg:col-span-3 rounded-2xl shadow-sm ${dashboard.totalOverdue > 0 ? 'border-destructive/20' : 'border-border'}`}>
          <CardContent className="pt-6 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">En mora</p>
                <InfoTooltip text="Deuda vencida acumulada pendiente de regularización." />
              </div>
              <AlertTriangle className={`h-4 w-4 ${dashboard.totalOverdue > 0 ? 'text-destructive' : 'text-muted-foreground/40'}`} />
            </div>
            <p className={`text-3xl font-black tracking-tighter ${dashboard.totalOverdue > 0 ? 'text-destructive' : 'text-muted-foreground/40'}`}>
              {formatCurrency(dashboard.totalOverdue)}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground/60 font-medium">
              {dashboard.overdueCount} pagos · {dashboard.overdueAthletesCount} atletas con mora
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 rounded-2xl border-border bg-card shadow-sm">
          <CardContent className="pt-6 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Avance contra esperado</p>
                <InfoTooltip text="Cobrado este mes comparado contra lo esperado para el mismo mes." />
              </div>
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="flex items-end justify-between gap-4">
              <p className={`text-3xl font-black tracking-tighter ${expectedProgress >= 80 ? 'text-emerald-600 dark:text-emerald-400' : expectedProgress >= 50 ? 'text-amber-500' : 'text-red-500'}`}>
                {expectedProgress}%
              </p>
              <p className="text-xs text-muted-foreground/70 text-right">
                {formatCurrency(dashboard.actualIncome)} / {formatCurrency(dashboard.expectedMonthTotal)}
              </p>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-muted/40 overflow-hidden">
              <div
                className={`h-full rounded-full ${expectedProgress >= 80 ? 'bg-emerald-500' : expectedProgress >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${expectedProgress}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 rounded-2xl border-border bg-card shadow-sm">
          <CardContent className="pt-6 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Tasa sobre emitido</p>
                <InfoTooltip text="Cobrado este mes versus pagos emitidos con vencimiento en el mismo mes." />
              </div>
              <BarChart3 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="flex items-end justify-between gap-4">
              <p className={`text-3xl font-black tracking-tighter ${emittedProgress >= 80 ? 'text-emerald-600 dark:text-emerald-400' : emittedProgress >= 50 ? 'text-amber-500' : 'text-red-500'}`}>
                {emittedProgress}%
              </p>
              <p className="text-xs text-muted-foreground/70 text-right">
                {formatCurrency(dashboard.actualIncome)} / {formatCurrency(dashboard.projectedIncome)}
              </p>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-muted/40 overflow-hidden">
              <div
                className={`h-full rounded-full ${emittedProgress >= 80 ? 'bg-emerald-500' : emittedProgress >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${emittedProgress}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 rounded-2xl border-border bg-card shadow-sm">
          <CardContent className="pt-6 pb-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Base activa</p>
              <Users className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-3xl font-black tracking-tighter text-foreground">{dashboard.activeSubscriptionsCount}</p>
            <p className="mt-1.5 text-xs text-muted-foreground/60 font-medium">
              Suscripciones activas · {dashboard.pendingCount} pagos pendientes abiertos
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ═══════════ CHARTS ROW ═══════════ */}
      <div className="order-11 grid grid-cols-1 gap-6 md:order-none xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <Card className="rounded-2xl border-white/[0.04] bg-card shadow-sm">
          <CardHeader className="pb-0 pt-5 px-6">
            <CardTitle className="text-sm font-black uppercase tracking-widest text-foreground">Cobrado vs Emitido</CardTitle>
            <p className="text-xs text-muted-foreground/70">Lectura mensual de los últimos 6 meses para saber si la cobranza acompaña la emisión de cuotas.</p>
          </CardHeader>
          <CardContent className="px-4 sm:px-6 pt-5 pb-6 overflow-x-auto">
            <div className="flex items-end gap-3 h-56 min-w-[420px]">
              {monthlyChart.map((m, i) => {
                const collectedH = Math.max(m.collected > 0 ? Math.round((m.collected / chartMax) * 168) : 0, m.collected > 0 ? 10 : 0)
                const emittedH = Math.max(m.emitted > 0 ? Math.round((m.emitted / chartMax) * 168) : 0, m.emitted > 0 ? 10 : 0)
                const overdueH = Math.max(m.overdue > 0 ? Math.round((m.overdue / chartMax) * 168) : 0, m.overdue > 0 ? 6 : 0)
                const isCurrent = i === monthlyChart.length - 1
                return (
                  <div key={m.key} className="flex-1 min-w-0 flex flex-col items-center gap-2">
                    <div className="flex items-end justify-center gap-1.5 h-44 w-full">
                      <div className="flex flex-col items-center gap-1 w-full">
                        <div
                          className={`w-full max-w-6 rounded-t-md ${isCurrent ? 'bg-emerald-500' : 'bg-emerald-500/50'}`}
                          style={{ height: collectedH }}
                        />
                        <span className="text-[11px] text-muted-foreground/60">Cob.</span>
                      </div>
                      <div className="flex flex-col items-center gap-1 w-full">
                        <div
                          className={`w-full max-w-6 rounded-t-md ${isCurrent ? 'bg-sky-500/90' : 'bg-sky-500/50'}`}
                          style={{ height: emittedH }}
                        />
                        <span className="text-[11px] text-muted-foreground/60">Emi.</span>
                      </div>
                      <div className="flex flex-col items-center gap-1 w-full">
                        <div
                          className="w-full max-w-6 rounded-t-md bg-destructive/60"
                          style={{ height: overdueH }}
                        />
                        <span className="text-[11px] text-muted-foreground/60">Mora</span>
                      </div>
                    </div>
                    <div className="text-center">
                      <p className={`text-[11px] font-bold ${isCurrent ? 'text-foreground' : 'text-muted-foreground/70'}`}>{m.label}</p>
                      <p className="text-[11px] text-muted-foreground/50">{formatCurrency(m.collected)}</p>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-[11px] font-bold uppercase tracking-widest text-muted-foreground/60">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 inline-block" />Cobrado</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-sky-500/90 inline-block" />Emitido</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-destructive/60 inline-block" />En mora</span>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-6">
          <Card className="rounded-2xl border-white/[0.04] bg-card shadow-sm">
            <CardHeader className="pb-0 pt-5 px-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest text-foreground">Mix por Método</CardTitle>
              <p className="text-xs text-muted-foreground/70">Solo pagos cobrados durante el mes actual.</p>
            </CardHeader>
            <CardContent className="px-6 pt-4 pb-5">
              {dashboard.methodMix.length === 0 ? (
                <p className="text-sm text-muted-foreground/60">Aún no hay cobros del mes para comparar métodos.</p>
              ) : (
                <div className="space-y-3">
                  {dashboard.methodMix.map((row) => (
                    <div key={row.method} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-muted-foreground truncate">{paymentMethodLabel(row.method)}</span>
                        <div className="text-right">
                          <p className="text-xs font-black text-foreground">{formatCurrency(row.amount)}</p>
                          <p className="text-[11px] text-muted-foreground/60">{row.count} pagos · {row.pct}%</p>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-muted/30 overflow-hidden">
                        <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(row.pct, 4)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-white/[0.04] bg-card shadow-sm">
            <CardHeader className="pb-0 pt-5 px-6">
              <CardTitle className="text-sm font-black uppercase tracking-widest text-foreground">Mora por Antigüedad</CardTitle>
              <p className="text-xs text-muted-foreground/70">Ayuda a separar mora reciente de deuda envejecida.</p>
            </CardHeader>
            <CardContent className="px-6 pt-4 pb-5">
              <div className="space-y-3">
                {[
                  { label: '1 a 30 días', value: dashboard.overdueAging.upTo30Days },
                  { label: '31 a 60 días', value: dashboard.overdueAging.from31To60Days },
                  { label: '+60 días', value: dashboard.overdueAging.over60Days },
                ].map((bucket) => {
                  const pct = dashboard.totalOverdue > 0 ? Math.round((bucket.value / dashboard.totalOverdue) * 100) : 0
                  return (
                    <div key={bucket.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-muted-foreground">{bucket.label}</span>
                        <span className="text-xs font-black text-foreground">{formatCurrency(bucket.value)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted/30 overflow-hidden">
                        <div className="h-full rounded-full bg-destructive/60" style={{ width: `${Math.max(pct, bucket.value > 0 ? 4 : 0)}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ═══════════ ATTENTION TODAY ═══════════ */}
      <div className="order-9 space-y-3 md:order-none">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Atención Hoy</h2>
            <p className="text-sm text-muted-foreground/70">Accesos rápidos a focos operativos de cobranza y seguimiento.</p>
          </div>
          <Badge variant="outline" className="rounded-full">KPIs del mes no cambian con filtros</Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Link href="/dashboard/payments?status=pending&paymentMethod=transfer">
            <Card className="rounded-2xl border-border bg-card shadow-sm hover:border-primary/30 hover:bg-muted/10 transition-colors">
              <CardContent className="pt-5 pb-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Transferencias</p>
                    <p className="mt-2 text-3xl font-black tracking-tighter text-foreground">{dashboard.pendingTransfersCount}</p>
                  </div>
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
                <p className="mt-2 text-xs text-muted-foreground/60">Pagos con comprobante o transferencia por revisar.</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard/payments?status=overdue">
            <Card className="rounded-2xl border-border bg-card shadow-sm hover:border-primary/30 hover:bg-muted/10 transition-colors">
              <CardContent className="pt-5 pb-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Vencidos semana</p>
                    <p className="mt-2 text-3xl font-black tracking-tighter text-foreground">{dashboard.overdueThisWeekCount}</p>
                  </div>
                  <Activity className="h-5 w-5 text-destructive" />
                </div>
                <p className="mt-2 text-xs text-muted-foreground/60">Pagos que entraron en mora durante los últimos 7 días.</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard/payments?status=overdue">
            <Card className="rounded-2xl border-border bg-card shadow-sm hover:border-primary/30 hover:bg-muted/10 transition-colors">
              <CardContent className="pt-5 pb-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Morosos</p>
                    <p className="mt-2 text-3xl font-black tracking-tighter text-foreground">{dashboard.overdueAthletesCount}</p>
                  </div>
                  <Users className="h-5 w-5 text-destructive" />
                </div>
                <p className="mt-2 text-xs text-muted-foreground/60">Atletas con al menos un pago vencido en cartera.</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/dashboard/payments">
            <Card className="rounded-2xl border-border bg-card shadow-sm hover:border-primary/30 hover:bg-muted/10 transition-colors">
              <CardContent className="pt-5 pb-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">Duplicados</p>
                    <p className="mt-2 text-3xl font-black tracking-tighter text-foreground">{dashboard.duplicateGroupsCount}</p>
                  </div>
                  <CalendarClock className="h-5 w-5 text-amber-500" />
                </div>
                <p className="mt-2 text-xs text-muted-foreground/60">Posibles cobros repetidos por atleta y mes de vencimiento.</p>
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>

      {/* ═══════════ MONTHLY COLLECTION BY ATHLETE ═══════════ */}
      {monthlyCollection && (
        <div className="order-10 md:order-none">
          <MonthlyCollectionPanel data={monthlyCollection} />
        </div>
      )}

      {/* ═══════════ OPERATIONS HEADER ═══════════ */}
      <div className="order-3 flex flex-col gap-4 md:order-none lg:flex-row lg:items-end lg:justify-between">
        <div className="hidden md:block">
          <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Movimientos y Cobranza</h2>
          <p className="mt-1 text-sm text-muted-foreground/70">
            Usa filtros para trabajar el detalle; el resumen superior sigue mostrando la salud mensual del club.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tableSummary.map((item) => (
            <Badge key={item} variant="outline" className={`rounded-full ${tableHasFilters ? '' : 'hidden md:inline-flex'}`}>
              {item}
            </Badge>
          ))}
          <BulkMarkAsPaidButton items={bulkPayable} />
        </div>
      </div>

      {/* ═══════════ FILTERS ═══════════ */}
      <Suspense fallback={null}>
        <PaymentsFilter
          className="order-4 md:order-none"
          currentStatus={params.status}
          currentMethod={paymentMethod || undefined}
          currentFrom={from || undefined}
          currentTo={to || undefined}
          currentPaidFrom={paidFrom || undefined}
          currentPaidTo={paidTo || undefined}
          currentSearch={search || undefined}
          currentAthleteName={athleteName || undefined}
          currentAmountMin={amountMin || undefined}
          currentAmountMax={amountMax || undefined}
        />
      </Suspense>

      {/* ═══════════ PAYMENTS TABLE ═══════════ */}
      {error ? (
        <Card className="order-5 rounded-2xl border-destructive/20 md:order-none">
          <CardContent className="py-12 text-center text-destructive font-bold">{error}</CardContent>
        </Card>
      ) : payments.length === 0 ? (
        <Card className="order-5 rounded-2xl border-white/[0.04] md:order-none">
          <CardContent className="py-20 text-center">
            <CreditCard className="w-14 h-14 mx-auto mb-5 text-muted-foreground/20" />
            <h3 className="font-black text-xl uppercase tracking-tight mb-2">Sin pagos registrados</h3>
            <p className="text-sm text-muted-foreground/70 font-medium mb-6">Registra el primer cobro del club</p>
            <Link href="/dashboard/payments/new">
              <Button className="rounded-xl font-black uppercase tracking-widest text-xs h-11 px-6">Registrar Pago</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card className="order-5 rounded-2xl border-white/[0.04] bg-card shadow-sm overflow-hidden md:order-none">
          {/* Table Header */}
          <div className="hidden md:grid grid-cols-[minmax(200px,2fr)_110px_minmax(140px,1.5fr)_120px_110px_130px_120px] gap-4 px-6 py-3.5 border-b border-white/[0.04] bg-muted/10">
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50">Atleta</span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50">Monto</span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50">Plan</span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50">Fecha pago</span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50 inline-flex items-center gap-1">
              Próximo pago
              <InfoTooltip text="Próxima fecha de cobro según la suscripción activa del atleta y el ciclo de su plan (a partir del inicio de período del pago)." />
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50">Estado Pago</span>
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50 text-right">Acciones</span>
          </div>

          {/* Table Rows */}
          <div className="divide-y divide-white/[0.03]">
            {payments.map((payment) => {
              const athlete = payment.athletes as { id: string; name: string; photo_url: string | null } | null
              const isDuplicate = dupKeys.has(`${athlete?.id ?? payment.athlete_id ?? ''}|${payment.due_date?.slice(0, 7) ?? ''}`)
              const notes = (payment as { notes?: string | null }).notes
              const plan = (payment as { plans?: { name: string; billing_cycle?: string } | null }).plans
              const athleteIdKey = athlete?.id ?? payment.athlete_id ?? ''
              const nextPay = athleteIdKey ? nextBillingByAthlete[athleteIdKey] ?? null : null
              const lastReminder = athleteIdKey ? reminders[athleteIdKey] ?? null : null
              const overdueDays =
                payment.status === 'overdue' && payment.due_date
                  ? Math.max(0, Math.floor((nowMs - new Date(`${payment.due_date}T12:00:00`).getTime()) / 86400000))
                  : 0

              return (
                <PaymentRowClient
                  key={payment.id}
                  payment={{
                    ...payment,
                    notes: notes ?? null,
                    athletes: athlete,
                    plans: plan ?? null,
                  }}
                  isDuplicate={isDuplicate}
                  nextBillingDate={nextPay}
                  overdueDays={overdueDays}
                  lastReminderLabel={lastReminder ? formatReminderAge(lastReminder.sentAt, nowMs) : null}
                  lastReminderTitle={
                    lastReminder
                      ? `Último cobro enviado: ${new Date(lastReminder.sentAt).toLocaleString('es-CL')}${lastReminder.sentCount > 1 ? ` · ${lastReminder.sentCount} envíos` : ''}`
                      : null
                  }
                />
              )
            })}
          </div>
        </Card>
      )}


      {/* ═══════════ PAGINATION ═══════════ */}
      {total > 25 && (
        <div className="order-6 flex items-center justify-between pt-2 md:order-none">
          <p className="text-xs font-bold text-muted-foreground/60 uppercase tracking-widest">
            Mostrando {(page - 1) * 25 + 1}–{Math.min(page * 25, total)} de {total}
          </p>
          <div className="flex items-center gap-1.5">
            {page > 1 && (
              <Link href={`/dashboard/payments?${makeQs({ page: String(page - 1) })}`}>
                <button className="w-9 h-9 rounded-xl border border-white/[0.06] bg-card flex items-center justify-center hover:bg-muted/20 hover:border-primary/30 transition-all text-muted-foreground hover:text-foreground">
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </Link>
            )}
            {/* Page numbers */}
            {Array.from({ length: Math.min(Math.ceil(total / 25), 5) }, (_, i) => {
              const p = i + 1
              const isCurrent = p === page
              return (
                <Link key={p} href={`/dashboard/payments?${makeQs({ page: String(p) })}`}>
                  <button className={`w-9 h-9 rounded-xl text-xs font-black flex items-center justify-center transition-all ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground shadow-[0_0_10px_rgba(var(--primary),0.3)]'
                      : 'border border-white/[0.06] bg-card text-muted-foreground hover:bg-muted/20 hover:border-primary/30 hover:text-foreground'
                  }`}>
                    {p}
                  </button>
                </Link>
              )
            })}
            {page * 25 < total && (
              <Link href={`/dashboard/payments?${makeQs({ page: String(page + 1) })}`}>
                <button className="w-9 h-9 rounded-xl border border-white/[0.06] bg-card flex items-center justify-center hover:bg-muted/20 hover:border-primary/30 transition-all text-muted-foreground hover:text-foreground">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
