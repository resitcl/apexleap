import { capitalize } from '@/components/calendar/format'
import { PaymentActions } from '@/components/payments/PaymentActions'
import { PaymentStatusBadge } from '@/components/payments/PaymentStatusBadge'
import { PAYMENT_ACTION, PAYMENT_AMOUNT, PAYMENT_DETAIL, PAYMENT_ROW, PAYMENT_WHAT } from '@/components/payments/row-layout'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { PaymentRow } from '@/lib/actions/payments'
import { formatDay, formatMoney } from '@/lib/format'
import { paymentMethodLabel } from '@/lib/payment-methods'
import type { LastReminder } from '@/lib/payment-reminders'
import { UNPAID_STATUSES } from '@/lib/payment-status'
import { cn } from '@/lib/utils'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/** «Plan Mensual – diciembre 2026» queda en «Diciembre 2026»: en la ficha, el plan se repetiría en cada fila. */
function shortConcept({ concept, plans }: PaymentRow): string {
  const rest = plans ? concept.replace(plans.name, '').replace(/^\s*[-–—]\s*|\s*[-–—]\s*$/g, '').trim() : ''
  return rest ? capitalize(rest) : concept
}

/** Los pagos de una sola persona. Con `actions`, cada uno trae sus botones. */
export function PaymentRows({ payments, today, actions }: {
  payments: PaymentRow[]
  today: string
  actions?: { lastReminder?: LastReminder; canRequest: boolean }
}) {
  return (
    <Table className="max-md:block">
      <TableHeader className="max-md:hidden">
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Concepto</TableHead>
          <TableHead>Vence</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className={cn('text-right', !actions && 'pr-5')}>Monto</TableHead>
          {actions && <TableHead><span className="sr-only">Acciones</span></TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody className="max-md:block">
        {payments.map((payment) => {
          const due = formatDay(payment.due_date, DATE)
          const paid = payment.status === 'paid' && payment.paid_at
            && [payment.payment_method && paymentMethodLabel(payment.payment_method), `el ${formatDay(payment.paid_at)}`].filter(Boolean).join(', ')
          const announced = UNPAID_STATUSES.includes(payment.status) && payment.payment_method === 'cash' && 'Avisó que paga en efectivo'
          return (
            <TableRow key={payment.id} className={PAYMENT_ROW}>
              <TableCell className={PAYMENT_WHAT}>
                <span className="block truncate font-medium" title={payment.concept}>{shortConcept(payment)}</span>
                <span className="block text-muted-foreground tabular-nums md:hidden">{payment.status === 'paid' ? 'Vencía' : 'Vence'} el {due}</span>
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums max-md:hidden">{due}</TableCell>
              <TableCell className={cn(PAYMENT_DETAIL, !actions && 'max-md:pt-1 max-md:pb-1.5')}>
                <span className="flex flex-wrap items-center gap-x-2">
                  <PaymentStatusBadge payment={payment} today={today} />
                  {actions && (paid || announced) && <span className="text-xs text-muted-foreground">{paid || announced}</span>}
                </span>
              </TableCell>
              <TableCell className={cn(PAYMENT_AMOUNT, !actions && 'md:pr-5')}>{formatMoney(payment.amount)}</TableCell>
              {actions && (
                <TableCell className={PAYMENT_ACTION}>
                  <PaymentActions payment={payment} lastReminder={actions.lastReminder} canRequest={actions.canRequest} onProfile />
                </TableCell>
              )}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
