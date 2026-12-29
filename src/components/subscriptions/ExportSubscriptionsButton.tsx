'use client'

import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { daysBetweenYmd } from '@/lib/billing-utils'
import { dmy, downloadCsv } from '@/lib/csv'
import { plural } from '@/lib/format'
import { subscriptionStatusOn } from './status'

interface Subscription {
  id: string
  status: string
  start_date: string | null
  end_date: string | null
  athletes: { name: string } | null
  plans: { name: string; price: number; billing_cycle: string } | null
}

const CYCLES: Record<string, string> = {
  monthly: 'Mensual', quarterly: 'Trimestral', semiannual: 'Semestral', annual: 'Anual', single: 'Único',
}

/** Descarga las suscripciones que se están viendo, con los filtros puestos. */
export function ExportSubscriptionsButton({ subscriptions, today, athleteLabel }: {
  subscriptions: Subscription[]
  /** Hoy en el club, AAAA-MM-DD. */
  today: string
  athleteLabel: string
}) {
  function save() {
    downloadCsv(`suscripciones-${today}.csv`, [
      [athleteLabel, 'Plan', 'Ciclo', 'Precio', 'Estado', 'Inicio', 'Vencimiento', 'Días hasta el vencimiento'],
      ...subscriptions.map((s) => [
        s.athletes?.name ?? '',
        s.plans?.name ?? '',
        CYCLES[s.plans?.billing_cycle ?? ''] ?? '',
        s.plans?.price ?? '',
        subscriptionStatusOn(today, s.status, s.end_date).label,
        dmy(s.start_date),
        dmy(s.end_date),
        s.end_date ? daysBetweenYmd(today, s.end_date) : '',
      ]),
    ])
    toast.success(plural(subscriptions.length, 'suscripción exportada', 'suscripciones exportadas'))
  }

  return (
    <Button type="button" variant="outline" onClick={save} disabled={subscriptions.length === 0}>
      <Download />
      Exportar
    </Button>
  )
}
