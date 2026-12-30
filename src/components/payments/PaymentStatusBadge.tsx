import { Badge } from '@/components/ui/badge'
import { daysBetweenYmd } from '@/lib/billing-utils'
import { plural } from '@/lib/format'
import { awaitsValidation, paymentRowTone } from '@/lib/payment-status'

/** En qué está un pago. De los vencidos dice hace cuánto. */
export function PaymentStatusBadge({ payment, today }: {
  payment: { status: string; due_date: string; payment_method?: string | null; notes?: string | null }
  today: string
}) {
  if (awaitsValidation(payment)) return <Badge variant="warning">Por validar</Badge>
  if (payment.status === 'overdue') {
    const days = daysBetweenYmd(payment.due_date, today)
    return <Badge variant="destructive">{days > 0 ? `Vencido hace ${plural(days, 'día', 'días')}` : 'Vencido'}</Badge>
  }
  return (
    <Badge variant={payment.status === 'paid' ? 'success' : payment.status === 'failed' ? 'destructive' : 'secondary'}>
      {paymentRowTone(payment.status).label}
    </Badge>
  )
}
