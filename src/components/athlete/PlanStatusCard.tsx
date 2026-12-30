import Link from 'next/link'
import { ActionCard } from '@/components/athlete/ActionCard'
import { Button } from '@/components/ui/button'
import { parseYmd } from '@/lib/billing-utils'
import { formatDay, formatMoney, formatPlanPrice } from '@/lib/format'
import { isAwaitingReview, pickSelfPayCharge } from '@/lib/self-pay'

export type OwedPayment = {
  id: string
  plan_id: string | null
  concept: string | null
  amount: number
  status: string
  due_date: string | null
  period_start: string | null
  payment_method: string | null
}

type Subscription = {
  end_date: string | null
  plans: { id: string; name: string; price: number; billing_cycle: string } | null
}

const PAYMENTS = '/dashboard/athlete/payments'
const DAY_MS = 86_400_000

const longDay = (ymd: string) => formatDay(ymd, { day: 'numeric', month: 'long' })

/** «vence hoy», «vence el 2 de enero» o «venció el 2 de diciembre». */
function dueText(ymd: string, today: string): string {
  if (ymd === today) return 'vence hoy'
  return `${ymd < today ? 'venció' : 'vence'} el ${longDay(ymd)}`
}

/**
 * Cómo va el plan y qué toca pagar, en una sola caja. El monto sale de `pickSelfPayCharge`, la misma
 * regla con que cobra el servidor, para que el botón nunca diga otra cifra.
 */
export function PlanStatusCard({ subscription, owed, today }: {
  /** La suscripción activa. */
  subscription: Subscription | null
  /** Cuotas pendientes y vencidas. */
  owed: OwedPayment[]
  /** Hoy, en la fecha del club. */
  today: string
}) {
  const plan = subscription?.plans ?? null
  const planName = plan?.name ?? 'Plan personal'
  const toPay = owed.filter((p) => !isAwaitingReview(p))
  const overdue = toPay.filter((p) => p.status === 'overdue')
  const total = (rows: OwedPayment[]) => formatMoney(rows.reduce((sum, p) => sum + Number(p.amount), 0))
  const charge = plan ? pickSelfPayCharge(owed, plan.id) : null
  const due = charge && !charge.inReview ? charge.payment : null

  const go = (label: string, urgent = false, href = PAYMENTS) => (
    <Button asChild variant={urgent ? 'destructive' : 'default'} className="max-md:w-full">
      <Link href={href}>{label}</Link>
    </Button>
  )
  const pay = (amount: number | undefined, urgent = false) =>
    go(amount === undefined ? 'Ver pagos' : `Pagar ${formatMoney(amount)}`, urgent)

  if (overdue.length > 0) {
    const [first] = overdue
    return (
      <ActionCard
        urgent
        title={overdue.length === 1 ? 'Tienes un pago vencido' : `Tienes ${overdue.length} pagos vencidos`}
        detail={overdue.length > 1
          ? `Suman ${total(overdue)}. Se paga una cuota a la vez, empezando por la más antigua.`
          : [first.concept ?? 'Cuota', formatMoney(first.amount), first.due_date && dueText(first.due_date, today)].filter(Boolean).join(', ')}
        action={pay(due?.amount, true)}
      />
    )
  }

  if (!subscription) {
    return (
      <ActionCard
        title="No tienes un plan activo"
        detail="Elige uno para empezar a entrenar."
        action={go('Ver planes', false, '/dashboard/athlete/select-plan')}
      />
    )
  }

  if (charge?.inReview) {
    return (
      <ActionCard
        title="Tu pago está en revisión"
        detail={`${charge.payment.concept ?? planName}, ${formatMoney(charge.payment.amount)}. Falta que la administración lo confirme.`}
      />
    )
  }

  if (due) {
    const late = !!due.due_date && due.due_date < today
    return (
      <ActionCard
        urgent={late}
        title={due.due_date ? `Tu cuota ${dueText(due.due_date, today)}` : 'Tienes una cuota por pagar'}
        detail={due.concept ?? planName}
        action={pay(due.amount, late)}
      />
    )
  }

  // Cobros que no son la cuota del plan: no se pagan en línea, pero hay que saber que están.
  if (toPay.length > 0) {
    return (
      <ActionCard
        title={toPay.length === 1 ? 'Tienes un pago pendiente' : `Tienes ${toPay.length} pagos pendientes`}
        detail={toPay.length === 1 ? `${toPay[0].concept ?? 'Pago'}, ${total(toPay)}` : `Suman ${total(toPay)}`}
        action={go('Ver pagos')}
      />
    )
  }

  const endDate = subscription.end_date
  const daysLeft = endDate && Math.round((parseYmd(endDate).getTime() - parseYmd(today).getTime()) / DAY_MS)
  if (endDate && Number(daysLeft) <= 7) {
    const expired = endDate < today
    return (
      <ActionCard
        urgent={expired}
        title={`Tu plan ${dueText(endDate, today)}`}
        detail={plan ? `${planName}, ${formatPlanPrice(plan.price, plan.billing_cycle)}` : planName}
        action={pay(plan?.price, expired)}
      />
    )
  }

  return <ActionCard title="Tu plan está al día" detail={endDate ? `${planName}, hasta el ${longDay(endDate)}` : planName} />
}
