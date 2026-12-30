'use client'

import { useEffect, useRef, useState } from 'react'
import { ActionCard } from '@/components/athlete/ActionCard'
import type { BankInfo } from '@/components/athlete/PaymentParts'
import { Button } from '@/components/ui/button'
import { formatMoney, formatPlanPrice, plural } from '@/lib/format'
import { PayNowModal, type DueCharge } from './PayNowModal'

interface PayNowButtonProps {
  planName: string
  planPrice: number
  planCycle: string
  /** Cuotas vencidas que el alumno aún no avisa haber pagado. */
  overdueCount: number
  overdueTotal: number
  hasPending: boolean
  /** Cuota que se cobrará; null si no hay deuda. */
  dueCharge?: DueCharge | null
  bankInfo?: BankInfo
  enabledMethods?: string[] | null
  cashInstructions?: string
  flowCheckoutUrl?: string | null
  mercadopagoCheckoutUrl?: string | null
}

export function PayNowButton({ overdueCount, overdueTotal, hasPending, ...payment }: PayNowButtonProps) {
  const { planName, planPrice, planCycle, dueCharge } = payment
  const hasOverdue = overdueCount > 0
  // Ya avisó todo lo que debe: solo queda esperar al club o reenviar el aviso.
  const onlyReview = dueCharge ? dueCharge.inReview : hasPending
  const canSwitch = onlyReview && !!dueCharge && !dueCharge.receiptSent
  const [open, setOpen] = useState(false)
  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  return (
    <>
      <ActionCard
        urgent={hasOverdue}
        title={
          hasOverdue
            ? `Tienes ${plural(overdueCount, 'pago vencido', 'pagos vencidos')} · ${formatMoney(overdueTotal)}`
            : onlyReview
              ? 'Pago pendiente de validación'
              : 'Pagar cuota del mes'
        }
        detail={
          hasOverdue
            ? onlyReview
              ? 'Tu último aviso está en revisión. Si tienes dudas por este pago, escribe a la administración.'
              : hasPending
                ? 'Tu aviso anterior sigue en revisión. Ahora puedes pagar la cuota que sigue.'
                : overdueCount > 1
                  ? 'Se paga una cuota a la vez, empezando por la más antigua.'
                  : 'Págalo aquí para mantener tu acceso.'
            : onlyReview
              ? 'Falta que la administración lo confirme.'
              : dueCharge
                ? `${dueCharge.concept} · ${formatMoney(dueCharge.amount)}`
                : `${planName} · ${formatPlanPrice(planPrice, planCycle)}`
        }
        action={
          <Button
            type="button"
            variant={onlyReview ? 'outline' : hasOverdue ? 'destructive' : 'default'}
            onClick={() => setOpen(true)}
            className="max-md:w-full"
          >
            {canSwitch ? 'Pagar por otro medio' : onlyReview ? 'Reenviar aviso' : hasOverdue ? 'Pagar ahora' : 'Pagar cuota'}
          </Button>
        }
      />

      {open && (
        <PayNowModal
          {...payment}
          onClose={() => {
            if (mountedRef.current) setOpen(false)
          }}
        />
      )}
    </>
  )
}
