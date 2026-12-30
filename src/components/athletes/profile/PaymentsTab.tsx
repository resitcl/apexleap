import Link from 'next/link'
import { subscriptionStatus } from '@/components/subscriptions/status'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, Panel, rowClass, StatStrip } from '@/components/ui/page-kit'
import type { AthleteListItem } from '@/lib/athlete-list'
import { formatDay, formatMoney, formatPlanPrice, plural } from '@/lib/format'
import { paymentMethodLabel } from '@/lib/payment-methods'
import type { LastReminder } from '@/lib/payment-reminders'
import { cn } from '@/lib/utils'
import type { AthleteProfile } from './data'
import { PaymentRows } from './PaymentRows'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

export function PaymentsTab({ profile, summary, today, lastReminder, canCharge, canRequest }: {
  profile: AthleteProfile
  summary: AthleteListItem
  today: string
  lastReminder?: LastReminder
  canCharge: boolean
  canRequest: boolean
}) {
  const { payments, subscriptions } = profile
  const year = today.slice(0, 4)
  const overdue = payments.filter((p) => p.status === 'overdue').length
  const paidThisYear = payments.filter((p) => p.status === 'paid' && p.paid_at?.startsWith(year))

  return (
    <>
      <StatStrip
        stats={[
          {
            label: 'Debe',
            value: formatMoney(summary.debt),
            tone: summary.debt > 0 ? 'danger' : undefined,
            hint: overdue > 0 ? plural(overdue, 'pago vencido', 'pagos vencidos') : summary.debt > 0 ? 'su cuota todavía no se emite' : 'nada vencido',
          },
          {
            label: `Pagado en ${year}`,
            value: formatMoney(paidThisYear.reduce((sum, p) => sum + Number(p.amount), 0)),
            hint: plural(paidThisYear.length, 'pago', 'pagos'),
          },
          {
            label: 'Último pago',
            value: summary.lastPaidOn ? formatDay(summary.lastPaidOn) : 'Ninguno',
            hint: summary.lastPaidMethod && paymentMethodLabel(summary.lastPaidMethod),
          },
        ]}
      />

      {payments.length > 0 ? (
        <div className="overflow-hidden rounded-xl border">
          <PaymentRows payments={payments} today={today} actions={canCharge ? { lastReminder, canRequest } : undefined} />
        </div>
      ) : (
        <EmptyState
          title="Todavía no tiene pagos"
          description="Aquí verás sus cuotas y todo lo que haya pagado."
          action={canCharge && !profile.archivedAt && (
            <Button asChild variant="outline"><Link href={`/dashboard/payments/new?athleteId=${profile.id}`}>Registrar pago</Link></Button>
          )}
        />
      )}

      {subscriptions.length > 0 && (
        <Panel
          flush
          title="Planes que ha tenido"
          aside={canCharge && (
            <Link href={`/dashboard/subscriptions?athleteId=${profile.id}`} className="font-medium text-primary hover:underline">Ver en Suscripciones</Link>
          )}
        >
          <ul>
            {subscriptions.map((s) => {
              const { label, variant } = subscriptionStatus(s.status)
              return (
                <li key={s.id} className={cn(rowClass, 'border-t')}>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-medium">{s.plan?.name ?? 'Plan eliminado'}</p>
                    <p className="text-muted-foreground tabular-nums">
                      {s.end_date ? `${formatDay(s.start_date, DATE)} al ${formatDay(s.end_date, DATE)}` : `Desde el ${formatDay(s.start_date, DATE)}`}
                    </p>
                  </div>
                  {s.plan && <span className="text-muted-foreground tabular-nums">{formatPlanPrice(s.plan.price, s.plan.billing_cycle)}</span>}
                  <Badge variant={variant}>{label}</Badge>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
    </>
  )
}
