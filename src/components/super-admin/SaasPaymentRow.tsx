import { Badge } from '@/components/ui/badge'
import { rowClass } from '@/components/ui/page-kit'
import { formatDay, formatMoney } from '@/lib/format'
import { chileDay } from '@/lib/saas'

const STATUSES: Record<string, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  paid: { label: 'Pagado', variant: 'success' },
  pending: { label: 'Pendiente', variant: 'warning' },
  failed: { label: 'Rechazado', variant: 'destructive' },
  refunded: { label: 'Devuelto', variant: 'secondary' },
}

/** Un cobro de ApexLeap a un club. Va dentro de un `Panel flush`. */
export function SaasPaymentRow({ payment, clubName }: {
  payment: { amount: number; status: string; billing_date: string }
  /** Cuando la lista junta varios clubes. */
  clubName?: string
}) {
  const status = STATUSES[payment.status] ?? STATUSES.pending
  const date = formatDay(chileDay(payment.billing_date), { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <li className={`${rowClass} border-t`}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{clubName ?? formatMoney(payment.amount)}</p>
        <p className="text-muted-foreground tabular-nums">{clubName ? `${formatMoney(payment.amount)} · ${date}` : date}</p>
      </div>
      <Badge variant={status.variant}>{status.label}</Badge>
    </li>
  )
}
