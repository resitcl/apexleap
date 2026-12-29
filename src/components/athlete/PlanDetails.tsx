import { formatMoney, formatPlanPrice } from '@/lib/format'

export type PlanOption = {
  id: string
  name: string
  description: string | null
  price: number
  billing_cycle: string
  session_limit: number | null
  enrollment_fee: number | null
}

/** Lo que distingue a un plan de otro, para elegir: precio, matrícula, cuántas clases y su descripción. */
export function PlanDetails({ plan }: { plan: PlanOption }) {
  return (
    <span className="block min-w-0 flex-1">
      <span className="block text-base font-semibold break-words">{plan.name}</span>
      <span className="mt-0.5 block font-medium tabular-nums">{formatPlanPrice(plan.price, plan.billing_cycle)}</span>
      {!!plan.enrollment_fee && plan.enrollment_fee > 0 && (
        <span className="block text-muted-foreground tabular-nums">Más {formatMoney(plan.enrollment_fee)} de matrícula</span>
      )}
      <span className="mt-2 block text-muted-foreground">
        {plan.session_limit
          ? `${plan.session_limit} ${plan.session_limit === 1 ? 'clase' : 'clases'} por ${plan.billing_cycle === 'single' ? 'plan' : 'ciclo'}`
          : 'Clases sin límite'}
      </span>
      {plan.description && <span className="mt-1 block break-words whitespace-pre-line text-muted-foreground">{plan.description}</span>}
    </span>
  )
}
