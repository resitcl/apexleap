export const dynamic = "force-dynamic"

import { Fragment, Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMySubscriptionStatus } from "@/lib/actions/athlete-enrollment"
import { createAdminClient } from "@/lib/supabase/admin"
import { getClubId, resolveCurrentAthleteIdInClub } from "@/lib/actions/club-context"
import { getAthletePaymentStatus } from "@/lib/actions/billing"
import { getClubSettings } from "@/lib/actions/settings"
import { formatPeriod, paidDay, parseYmd, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { resolveFlowConfigFromSettings } from "@/lib/flow"
import { formatDay, formatMoney, formatPlanPrice, plural } from "@/lib/format"
import { resolveMercadoPagoConfigFromSettings } from "@/lib/mercadopago"
import { isGatewayMethod } from "@/lib/payment-import-format"
import { getEnabledPaymentMethodIdsFromClubSettings, isOfflinePaymentMethod } from "@/lib/payment-methods"
import { paymentRowTone } from "@/lib/payment-status"
import { isAwaitingReview, isPlanCharge, pickSelfPayCharge, sentReceipt } from "@/lib/self-pay"
import { ActionCard } from "@/components/athlete/ActionCard"
import { FlowPaymentBanner } from "@/components/athlete/FlowPaymentBanner"
import { MercadoPagoPaymentBanner } from "@/components/athlete/MercadoPagoPaymentBanner"
import { NoProfile } from "@/components/athlete/NoProfile"
import { PayNowButton } from "@/components/athlete/PayNowButton"
import { PageHeader } from "@/components/shell/PageHeader"
import { subscriptionStatusOn } from "@/components/subscriptions/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataList, Page, Panel, StatStrip } from "@/components/ui/page-kit"

export const metadata = { title: "Pagos" }

const ROW_BADGE: Record<string, "success" | "warning" | "destructive"> = {
  paid: "success",
  pending: "warning",
  overdue: "destructive",
  failed: "destructive",
}

const longDate = (ymd: string) => formatDay(ymd, { day: "numeric", month: "long", year: "numeric" })

export default async function AthletePaymentsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const athleteId = await resolveCurrentAthleteIdInClub()
  if (!athleteId) return <NoProfile />

  const clubId = await getClubId()
  const supabase = createAdminClient()
  const timeZone = await getClubTimeZone()
  const today = todayYmd(timeZone)

  const [subStatus, paymentStatus, clubSettings, { data: payments }] = await Promise.all([
    getMySubscriptionStatus(),
    // Detailed payment status with periods
    getAthletePaymentStatus(athleteId).catch(() => null),
    // Club settings for bank info and enabled payment methods (used in PayNow modal)
    getClubSettings().catch(() => null),
    supabase
      .from('payments')
      .select('id, plan_id, concept, amount, status, due_date, paid_at, created_at, period_start, period_end, payment_method, notes')
      .eq('club_id', clubId)
      .eq('athlete_id', athleteId)
      .order('due_date', { ascending: false })
      .limit(50),
  ])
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
  const inReviewPayments = paymentsList.filter(isAwaitingReview)
  const overdueToPay = overduePayments.filter((p) => !isAwaitingReview(p))
  // Lo atrasado que el botón no cobra: de un plan anterior o suelto. Limita el acceso igual, aunque la tarea diaria
  // todavía no lo marque vencido (ver `getAthleteFinancialAccessState`).
  const isPayableHere = (p: (typeof paymentsList)[number]) => !!plan && isPlanCharge(p, plan.id)
  const overdueHere = overdueToPay.filter(isPayableHere)
  const overdueElsewhere = [...pendingPayments.filter((p) => p.due_date < today), ...overduePayments]
    .filter((p) => !isAwaitingReview(p) && !isGatewayMethod(p.payment_method) && !isPayableHere(p))
  const overdueCount = overdueHere.length + overdueElsewhere.length
  // Una vencida ya avisada cuenta como pendiente (de validar), igual que en el aviso de arriba.
  const pendingCount = pendingPayments.length + overduePayments.length - overdueCount
  const total = (rows: typeof paymentsList) => rows.reduce((sum, p) => sum + Number(p.amount), 0)

  // La misma regla que usa el servidor al cobrar, con el monto propio de la cuota.
  const charge = plan ? pickSelfPayCharge(paymentsList, plan.id) : null
  const dueCharge = charge
    ? {
        // Una fila creada por un checkout abandonado se reemplaza al reintentar: su id no sirve de referencia.
        paymentId: isGatewayMethod(charge.payment.payment_method) ? null : charge.payment.id,
        concept: charge.payment.concept ?? plan!.name,
        amount: Math.round(Number(charge.payment.amount)),
        inReview: charge.inReview,
        receiptSent: sentReceipt(charge.payment),
      }
    : null

  const planStatus = sub && subscriptionStatusOn(today, sub.status, sub.end_date)
  const daysLeft = sub?.end_date ? Math.round((parseYmd(sub.end_date).getTime() - parseYmd(today).getTime()) / 86_400_000) : 0

  const planSection = sub && plan && planStatus ? (
    <Panel title={plan.name} aside={<Badge variant={planStatus.variant}>{planStatus.label}</Badge>}>
      <DataList
        className="md:grid md:grid-cols-2 md:gap-x-12 md:gap-y-2.5 md:space-y-0"
        items={[
          { label: "Precio", value: formatPlanPrice(plan.price, plan.billing_cycle) },
          {
            label: "Vence",
            // En la última semana los días ya van en la etiqueta del estado.
            value: sub.end_date ? `${longDate(sub.end_date)}${daysLeft > 7 ? ` · ${daysLeft} días` : ""}` : "Suscripción indefinida",
          },
          paymentStatus?.currentPeriod && {
            label: "Período actual",
            value: formatPeriod(parseYmd(paymentStatus.currentPeriod.start), parseYmd(paymentStatus.currentPeriod.end)),
          },
          paymentStatus?.nextBillingDate && { label: "Próximo pago", value: longDate(paymentStatus.nextBillingDate) },
        ]}
      />
    </Panel>
  ) : (
    <ActionCard
      title="No tienes un plan activo"
      action={
        <Button asChild className="max-md:w-full">
          <Link href="/dashboard/athlete/select-plan">Elegir un plan</Link>
        </Button>
      }
    />
  )

  // Sin suscripción activa no se puede pagar desde el portal (`submitSelfPayment` la exige), y con una se paga solo ese plan.
  const paySection = (
    <>
      {overdueElsewhere.length > 0 && (
        <ActionCard
          urgent
          title={`Tienes ${plural(overdueElsewhere.length, "pago vencido", "pagos vencidos")} · ${formatMoney(total(overdueElsewhere))}`}
          detail={
            plan
              ? "Desde aquí solo se paga tu plan actual. Para regularizar este monto, escribe a la administración."
              : "No tienes un plan activo para pagar desde aquí. Escribe a la administración."
          }
        />
      )}
      {sub && plan && (
        <PayNowButton
          planName={plan.name}
          planPrice={plan.price}
          planCycle={plan.billing_cycle}
          overdueCount={overdueHere.length}
          overdueTotal={total(overdueHere)}
          hasPending={inReviewPayments.length > 0}
          dueCharge={dueCharge}
          bankInfo={bankInfo}
          enabledMethods={enabledMethods}
          cashInstructions={cashInstructions}
          flowCheckoutUrl={flowCheckoutUrl}
          mercadopagoCheckoutUrl={mercadopagoCheckoutUrl}
        />
      )}
    </>
  )

  // Con deuda, pagar va primero. Las `key` son fijas para que React mueva el bloque sin desmontarlo:
  // al avisar un pago la página se refresca y el modal abierto perdería su confirmación.
  const sections = [
    { key: 'pay', node: paySection },
    { key: 'plan', node: planSection },
  ]
  if (overdueCount === 0) sections.reverse()

  return (
    <Page>
      <PageHeader />

      {/* useSearchParams() requiere Suspense: sin él, un fallo de hidratación de los banners
          (justo la página de retorno de la pasarela con ?mp=…) escala a toda la página. */}
      <Suspense fallback={null}>
        <FlowPaymentBanner />
        <MercadoPagoPaymentBanner />
      </Suspense>

      {sections.map(({ key, node }) => <Fragment key={key}>{node}</Fragment>)}

      <StatStrip
        stats={[
          { label: "Pagos confirmados", value: formatMoney(totalPaid) },
          { label: "Pendientes", value: pendingCount, tone: pendingCount > 0 ? "warning" : undefined },
          { label: "Vencidos", value: overdueCount, tone: overdueCount > 0 ? "danger" : undefined },
        ]}
      />

      <Panel title="Historial de pagos" flush>
        {paymentsList.length === 0 ? (
          <p className="border-t px-4 py-10 text-center text-muted-foreground">No hay pagos registrados.</p>
        ) : (
          <ul>
            {paymentsList.map((p) => (
              <li key={p.id} className="flex items-center gap-4 border-t border-row px-5 py-3 md:px-6">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">{p.concept ?? "Pago recurrente"}</p>
                  <p className="text-muted-foreground">
                    {[
                      p.period_start && p.period_end && `Cubre ${formatPeriod(parseYmd(p.period_start), parseYmd(p.period_end))}`,
                      p.due_date && `Vence: ${formatDay(p.due_date)}`,
                      p.paid_at && `Pagado: ${formatDay(paidDay(p.paid_at, timeZone))}`,
                    ].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 md:flex-row-reverse md:items-center md:gap-4">
                  <span className="text-right font-semibold tabular-nums md:w-24">{formatMoney(p.amount)}</span>
                  <Badge variant={ROW_BADGE[p.status] ?? "secondary"}>{paymentRowTone(p.status).label}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Page>
  )
}
