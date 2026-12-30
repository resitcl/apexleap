'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getPayments } from '@/lib/actions/payments'
import { todayYmd, ymdFromDate } from '@/lib/billing-utils'
import { downloadCsv } from '@/lib/csv'
import { errorText } from '@/lib/error-text'
import { plural } from '@/lib/format'
import { PAYMENT_METHOD_LABELS } from '@/lib/payment-methods'
import { paymentRowTone } from '@/lib/payment-status'
import type { PaymentFilters } from './filters'

const HEADERS = ['Alumno', 'Concepto', 'Plan', 'Monto', 'Estado', 'Medio de pago', 'Vencimiento', 'Pagado el', 'Creado']

/** `2026-12-31` → `31-12-2026`. */
const day = (value: string | null) => value?.slice(0, 10).split('-').reverse().join('-') ?? ''

/** Descarga un CSV con todos los pagos que cumplen los filtros, no solo los de la página visible. */
export function ExportPaymentsButton({ filters }: { filters: PaymentFilters }) {
  const [loading, setLoading] = useState(false)

  async function download() {
    setLoading(true)
    try {
      const { payments } = await getPayments(filters)
      if (payments.length === 0) {
        toast.info('No hay pagos para exportar con estos filtros')
        return
      }
      const rows = payments.map((p) => [
        p.athletes?.name ?? '',
        p.concept,
        p.plans?.name ?? '',
        Math.round(Number(p.amount)),
        paymentRowTone(p.status).label,
        PAYMENT_METHOD_LABELS[p.payment_method ?? ''] ?? p.payment_method ?? '',
        day(p.due_date),
        day(p.paid_at),
        day(ymdFromDate(new Date(p.created_at))),
      ])
      downloadCsv(`pagos-${todayYmd()}.csv`, [HEADERS, ...rows])
      toast.success(plural(payments.length, 'pago exportado', 'pagos exportados'))
    } catch (err) {
      toast.error(errorText(err, 'No se pudo exportar. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button type="button" variant="outline" onClick={download} disabled={loading}>
      <Download />
      {loading ? 'Exportando…' : 'Exportar esta lista'}
    </Button>
  )
}
