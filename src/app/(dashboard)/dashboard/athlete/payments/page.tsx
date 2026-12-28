export const dynamic = "force-dynamic"

import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMySubscriptionStatus } from "@/lib/actions/athlete-enrollment"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CreditCard, Clock, CheckCircle, AlertTriangle, Calendar, Repeat2, ShieldCheck, Info } from "lucide-react"
import { createAdminClient } from "@/lib/supabase/admin"
import { getClubId } from "@/lib/actions/club-context"
import { getAthletePaymentStatus } from "@/lib/actions/billing"
import { formatPeriod, nowInTimeZone } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { PayNowButton } from "@/components/athlete/PayNowButton"
import { getClubSettings } from "@/lib/actions/settings"
import { getEnabledPaymentMethodIdsFromClubSettings, isOfflinePaymentMethod } from "@/lib/payment-methods"
import { resolveFlowConfigFromSettings } from "@/lib/flow"
import { resolveMercadoPagoConfigFromSettings } from "@/lib/mercadopago"
import { AthleteSectionHeader } from "@/components/athlete/AthleteSectionHeader"
import { FlowPaymentBanner } from "@/components/athlete/FlowPaymentBanner"
import { MercadoPagoPaymentBanner } from "@/components/athlete/MercadoPagoPaymentBanner"
import { paymentRowTone } from "@/lib/payment-status"

/** Salud de la suscripción: verde vigente, ámbar por vencer, rojo vencida. */
function subscriptionTone(daysLeft: number | null) {
  if (daysLeft !== null && daysLeft <= 0) {
    return {
      text: "text-red-600 dark:text-red-400",
      icon: "text-red-500",
      badge: "bg-red-500 text-white",
      iconBox: "bg-red-500/15 border-red-500/30",
      card: "border-red-500/30 bg-red-500/5",
      label: "Vencida",
    }
  }
  if (daysLeft !== null && daysLeft <= 7) {
    return {
      text: "text-amber-600 dark:text-amber-400",
      icon: "text-amber-500",
      badge: "bg-amber-500 text-white",
      iconBox: "bg-amber-500/15 border-amber-500/30",
      card: "border-amber-500/30 bg-amber-500/5",
      label: "Por vencer",
    }
  }
  return {
    text: "text-emerald-600 dark:text-emerald-400",
    icon: "text-emerald-500",
    badge: "bg-emerald-500 text-white",
    iconBox: "bg-emerald-500/15 border-emerald-500/30",
    card: "border-emerald-500/25 bg-emerald-500/5",
    label: "Activa",
  }
}

const BILLING_LABEL: Record<string, string> = {
  monthly: "mensual", quarterly: "trimestral", semiannual: "semestral", annual: "anual", single: "pago único",
}

export default async function AthletePaymentsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const subStatus = await getMySubscriptionStatus().catch(() => null)
  if (!subStatus?.hasAthleteProfile) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Tu perfil de atleta aún no ha sido vinculado.</p>
      </div>
    )
  }

  const clubId = await getClubId()
  const supabase = createAdminClient()
  const athleteId = subStatus.athlete!.id

  // Get detailed payment status with periods
  const paymentStatus = await getAthletePaymentStatus(athleteId).catch(() => null)

  // Get club settings for bank info and enabled payment methods (used in PayNow modal)
  const clubSettings = await getClubSettings().catch(() => null)
  const rawSettings = (clubSettings?.settings ?? {}) as Record<string, unknown>
  const paymentSettingsBlock = rawSettings.payment_settings as {
    bank_info?: Record<string, string> | null
    cash_instructions?: string
    flow?: { checkout_url?: string; checkoutUrl?: string }
    mercadopago?: { checkout_url?: string; checkoutUrl?: string }
  } | null | undefined
  const mergedBank = {
    ...((rawSettings.bank_info as Record<string, string> | undefined) ?? {}),
    ...((paymentSettingsBlock?.bank_info as Record<string, string> | undefined) ?? {}),
  }
  const bankInfo = Object.keys(mergedBank).length > 0 ? mergedBank : null
  const cashInstructions = paymentSettingsBlock?.cash_instructions ?? undefined
  const flowCheckoutUrl =
    paymentSettingsBlock?.flow?.checkout_url?.trim() ||
    paymentSettingsBlock?.flow?.checkoutUrl?.trim() ||
    null
  const mercadopagoCheckoutUrl =
    paymentSettingsBlock?.mercadopago?.checkout_url?.trim() ||
    paymentSettingsBlock?.mercadopago?.checkoutUrl?.trim() ||
    null

  // Solo se ofrecen medios con los que el pago se puede completar: transferencia y efectivo (los
  // confirma el admin) y las pasarelas que tienen checkout —integración por API o, en su defecto,
  // el link de pago del club—. Webpay y Khipu no tienen ninguna de las dos cosas: elegirlos
  // mostraba "listo" sin cobrar nada. Un club sin medios configurados ofrece los dos offline.
  const gatewayReady: Record<string, boolean> = {
    flow: !!resolveFlowConfigFromSettings(rawSettings) || !!flowCheckoutUrl,
    mercadopago: !!resolveMercadoPagoConfigFromSettings(rawSettings) || !!mercadopagoCheckoutUrl,
  }
  const enabledMethods = (getEnabledPaymentMethodIdsFromClubSettings(rawSettings) ?? ['transfer', 'cash']).filter(
    (id) => isOfflinePaymentMethod(id) || gatewayReady[id] === true,
  )

  const { data: payments } = await supabase
    .from('payments')
    .select('id, plan_id, concept, amount, status, due_date, paid_at, created_at, period_start, period_end, payment_method')
    .eq('club_id', clubId)
    .eq('athlete_id', athleteId)
    .order('due_date', { ascending: false })
    .limit(50)

  const paymentsList = payments ?? []

  const sub = subStatus.subscription
  const plan = sub ? (sub.plans as unknown as { id: string; name: string; price: number; billing_cycle: string } | null) : null

  const pendingPayments = paymentsList.filter((p) => p.status === 'pending')
  const overduePayments = paymentsList.filter((p) => p.status === 'overdue')
  const totalPaid = paymentsList.filter((p) => p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0)

  // "En revisión" = el alumno ya avisó un pago por transferencia/efectivo y falta que el admin lo
  // valide. La cuota conserva su estado y vencimiento reales (avisar ya no reinicia la mora), así
  // que se distingue aquí: no se le dice "vencido, paga" a quien ya envió su comprobante, ni
  // "tu comprobante está en revisión" a quien solo tiene la cuota del mes emitida y sin pagar.
  const awaitingReview = (p: { status: string; payment_method?: string | null }) =>
    (p.status === 'pending' || p.status === 'overdue') && isOfflinePaymentMethod(p.payment_method ?? '')
  const inReviewPayments = paymentsList.filter(awaitingReview)
  const overdueToPay = overduePayments.filter((p) => !awaitingReview(p))
  // Una vencida ya avisada cuenta como pendiente (de validar), igual que en el aviso de arriba.
  const pendingCount = pendingPayments.length + overduePayments.length - overdueToPay.length
  const totalOverdueToPay = overdueToPay.reduce((sum, p) => sum + Number(p.amount), 0)

  // La cuota que cobrará el servidor: la pendiente más antigua del plan, por su propio monto.
  // Mismo criterio que `resolveSelfPayPeriod` / `ensureSelfPayPayment` en athlete-enrollment.ts.
  const oldestOwed = plan
    ? paymentsList
        .filter((p) => (p.status === 'pending' || p.status === 'overdue') && p.period_start && p.plan_id === plan.id)
        .sort((a, b) => String(a.period_start).localeCompare(String(b.period_start)))[0]
    : undefined
  const dueCharge = oldestOwed
    ? { concept: oldestOwed.concept ?? plan!.name, amount: Math.round(Number(oldestOwed.amount)) }
    : null

  // Days until subscription expires
  let daysLeft: number | null = null
  let daysLeftLabel = ""
  if (sub?.end_date) {
    const end = new Date(sub.end_date)
    const today = nowInTimeZone(await getClubTimeZone())
    today.setHours(0, 0, 0, 0)
    daysLeft = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    daysLeftLabel = daysLeft <= 0 ? "Vencida" : `${daysLeft} días`
  }
  const subTone = subscriptionTone(daysLeft)

  const planSection = sub && plan ? (
    <Card className={`rounded-2xl border ${subTone.card} shadow-sm relative overflow-hidden`}>
      {daysLeft !== null && daysLeft <= 7 && daysLeft > 0 && <div className="absolute inset-0 bg-amber-500/10 animate-pulse" />}
      <CardContent className="py-6 relative z-10">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${subTone.iconBox}`}>
              <ShieldCheck className={`w-8 h-8 ${subTone.icon}`} />
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <p className="font-black text-xl tracking-tight leading-none">{plan.name}</p>
                <Badge className={`text-[10px] uppercase font-black tracking-widest px-2 py-0.5 ${subTone.badge}`}>{subTone.label}</Badge>
              </div>
              <p className="text-xs uppercase font-bold tracking-widest text-muted-foreground/80 mt-2">
                ${plan.price.toLocaleString('es-CL')} <span className="text-muted-foreground/40 mx-1">/</span> {BILLING_LABEL[plan.billing_cycle] ?? plan.billing_cycle}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right w-full sm:w-auto p-4 sm:p-0 bg-background/50 sm:bg-transparent rounded-xl border sm:border-0 border-white/[0.04]">
            {daysLeft !== null ? (
              <>
                <p className={`text-3xl font-black tracking-tighter ${subTone.text}`}>{daysLeftLabel}</p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                  Vence: <strong className="text-foreground">{new Date(sub.end_date!).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}</strong>
                </p>
              </>
            ) : (
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Suscripción Indefinida</p>
            )}
          </div>
        </div>
        
        {/* Period coverage info */}
        {paymentStatus?.currentPeriod && (
          <div className="mt-6 pt-5 border-t border-border/30 grid grid-cols-2 gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-8 h-8 rounded-full bg-muted/60 flex items-center justify-center border border-white/[0.04]">
                <Info className="w-4 h-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-[9px] uppercase font-black tracking-widest text-muted-foreground">Período actual</p>
                <p className="text-xs font-bold mt-0.5 text-foreground">
                  {formatPeriod(new Date(paymentStatus.currentPeriod.start), new Date(paymentStatus.currentPeriod.end))}
                </p>
              </div>
            </div>
            {paymentStatus.nextBillingDate && (
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-8 h-8 rounded-full bg-muted/60 flex items-center justify-center border border-white/[0.04]">
                  <Calendar className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-[9px] uppercase font-black tracking-widest text-muted-foreground">Próximo pago</p>
                  <p className="text-xs font-bold mt-0.5 text-foreground">
                    {new Date(paymentStatus.nextBillingDate).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  ) : (
    <Card className="rounded-2xl border-dashed border-white/[0.05] bg-muted/5">
      <CardContent className="py-12 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
          <div className="w-14 h-14 rounded-2xl bg-muted/40 flex items-center justify-center">
            <Repeat2 className="w-6 h-6 text-muted-foreground/50 shrink-0" />
          </div>
          <p className="text-lg font-medium text-muted-foreground">No tienes una suscripción base en el club.</p>
        </div>
        <Link href="/dashboard/athlete/select-plan">
          <Button size="lg" className="font-bold uppercase tracking-widest text-xs">Asociar Plan</Button>
        </Link>
      </CardContent>
    </Card>
  )

  // Sin suscripción activa no se puede pagar desde el portal (`submitSelfPayment` la exige).
  const paySection = sub && plan ? (
    <PayNowButton
      planName={plan.name}
      planPrice={plan.price}
      planCycle={plan.billing_cycle}
      overdueCount={overdueToPay.length}
      overdueTotal={totalOverdueToPay}
      hasPending={inReviewPayments.length > 0}
      chargeInReview={!!oldestOwed && awaitingReview(oldestOwed)}
      dueCharge={dueCharge}
      bankInfo={bankInfo}
      enabledMethods={enabledMethods}
      cashInstructions={cashInstructions}
      flowCheckoutUrl={flowCheckoutUrl}
      mercadopagoCheckoutUrl={mercadopagoCheckoutUrl}
    />
  ) : overdueToPay.length > 0 ? (
    <Card className="rounded-2xl border-destructive/30 bg-destructive/10 py-0">
      <CardContent className="py-4 flex items-start sm:items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-destructive" />
        </div>
        <div className="flex-1">
          <p className="text-base text-destructive font-black tracking-tight">
            Tienes {overdueToPay.length} pago{overdueToPay.length > 1 ? "s" : ""} vencido{overdueToPay.length > 1 ? "s" : ""} · ${totalOverdueToPay.toLocaleString('es-CL')}
          </p>
          <p className="text-xs text-muted-foreground font-medium mt-1">
            No tienes un plan activo para pagar desde aquí. Contacta a la administración del club.
          </p>
        </div>
      </CardContent>
    </Card>
  ) : null

  // Con deuda, pagar va primero. Las `key` son fijas para que React mueva el bloque sin desmontarlo:
  // al avisar un pago la página se refresca y el modal abierto perdería su confirmación.
  const sections = [
    { key: 'pay', node: paySection },
    { key: 'plan', node: planSection },
  ]
  if (overdueToPay.length === 0) sections.reverse()

  return (
    <div className="space-y-8 pb-12 pt-1">
      <AthleteSectionHeader
        icon={CreditCard}
        title="Mis pagos"
        description="Estado de tu plan, historial de transacciones y cuotas mensuales pendientes."
      />

      {/* useSearchParams() requiere Suspense: sin él, un fallo de hidratación de los banners
          (justo la página de retorno de la pasarela con ?mp=…) escala a toda la página. */}
      <Suspense fallback={null}>
        <FlowPaymentBanner />
        <MercadoPagoPaymentBanner />
      </Suspense>

      {/* El div evita que `space-y` le ponga margen al modal (fixed), que dejaba una franja sin cubrir. */}
      {sections.map(({ key, node }) => (node ? <div key={key}>{node}</div> : null))}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <Card className="col-span-2 sm:col-span-1 rounded-2xl border-white/[0.04] bg-card py-0 shadow-sm hover:border-emerald-500/20 transition-colors">
          <CardContent className="py-6 text-center">
            <p className="text-2xl sm:text-4xl font-black text-emerald-600 dark:text-emerald-400">${totalPaid.toLocaleString('es-CL')}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2">Pagos Confirmados</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-white/[0.04] bg-card py-0 shadow-sm">
          <CardContent className="py-6 text-center">
            <p className={`text-2xl sm:text-4xl font-black ${pendingCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground/30"}`}>
              {pendingCount}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2">Pendientes</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-white/[0.04] bg-card py-0 shadow-sm">
          <CardContent className="py-6 text-center">
            <p className={`text-2xl sm:text-4xl font-black ${overdueToPay.length > 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground/30"}`}>
              {overdueToPay.length}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2">Vencidos</p>
          </CardContent>
        </Card>
      </div>

      {/* Payment history */}
      <Card className="rounded-2xl border border-white/[0.04] bg-card shadow-sm overflow-hidden">
        <CardHeader className="pb-4 border-b border-border/30 bg-muted/10 px-6 sm:px-8 pt-6">
          <CardTitle className="text-lg font-black tracking-tight uppercase flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-primary" /> Historial y Transacciones
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {paymentsList.length === 0 ? (
            <div className="py-16 text-center">
              <CreditCard className="w-12 h-12 mx-auto mb-4 text-muted-foreground/30" />
              <p className="text-sm font-medium text-muted-foreground/70">No hay transacciones registradas.</p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-border/20">
              {paymentsList.map((p) => {
                const tone = paymentRowTone(p.status)
                const hasPeriod = p.period_start && p.period_end
                const isPaid = p.status === 'paid'
                const isOverdue = p.status === 'overdue'

                return (
                  <div key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-4 px-6 sm:px-8 py-5 hover:bg-muted/5 transition-colors">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${tone.bg} ${tone.text}`}>
                      {isPaid ? <CheckCircle className="w-5 h-5" /> : 
                       isOverdue ? <AlertTriangle className="w-5 h-5" /> : 
                       <Clock className="w-5 h-5" />}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-black tracking-tight text-foreground truncate">{p.concept ?? 'Pago recurrente'}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[10px] uppercase font-bold tracking-widest text-muted-foreground/70">
                        {hasPeriod && (
                          <span className="flex items-center gap-1.5 bg-background border border-white/[0.04] px-2 py-0.5 rounded">
                            <ShieldCheck className={`w-3 h-3 ${isPaid ? 'text-emerald-500' : 'text-muted-foreground/50'}`} />
                            Cubre {formatPeriod(new Date(p.period_start!), new Date(p.period_end!))}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {p.due_date && `Vence: ${new Date(p.due_date).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}`}
                        </span>
                        {p.paid_at && (
                          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            • Pagado: {new Date(p.paid_at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-center shrink-0 gap-2 sm:gap-1">
                      <p className="font-black text-xl tracking-tighter text-foreground">${Number(p.amount).toLocaleString('es-CL')}</p>
                      <Badge className={`text-[9px] uppercase font-black tracking-widest px-2 py-0.5 ${
                        isPaid ? 'bg-emerald-500 text-white' :
                        isOverdue ? 'bg-red-500 text-white' :
                        p.status === 'pending' ? 'bg-amber-500 text-white' :
                        'bg-muted text-muted-foreground'
                      }`}>
                        {tone.label}
                      </Badge>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
