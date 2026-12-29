'use client'

import { useState } from 'react'
import { useEffect, useRef } from 'react'
import { PayNowModal, type DueCharge } from './PayNowModal'
import { CreditCard, AlertTriangle, Clock, RefreshCw } from 'lucide-react'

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
  bankInfo?: {
    bank_name?: string
    account_type?: string
    account_number?: string
    account_holder?: string
    rut?: string
    email?: string
  } | null
  enabledMethods?: string[] | null
  cashInstructions?: string
  flowCheckoutUrl?: string | null
  mercadopagoCheckoutUrl?: string | null
}

export function PayNowButton({ planName, planPrice, planCycle, overdueCount, overdueTotal, hasPending, dueCharge, bankInfo, enabledMethods, cashInstructions, flowCheckoutUrl, mercadopagoCheckoutUrl }: PayNowButtonProps) {
  const hasOverdue = overdueCount > 0
  // Ya avisó todo lo que debe: solo queda esperar al club o reenviar el aviso.
  const onlyReview = dueCharge ? dueCharge.inReview : hasPending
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
      {/* Primary CTA banner */}
      <div className={`rounded-xl p-5 sm:p-6 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
        hasOverdue
          ? 'border-danger/30 bg-danger-soft'
          : 'border-primary/30 bg-primary-soft'
      }`}>
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
            hasOverdue ? 'bg-danger-soft' : 'bg-primary-soft'
          }`}>
            {hasOverdue
              ? <AlertTriangle className="w-6 h-6 text-destructive" />
              : onlyReview
                ? <Clock className="w-6 h-6 text-warning" />
                : <RefreshCw className="w-6 h-6 text-primary" />
            }
          </div>
          <div>
            <p className={`font-semibold text-base ${hasOverdue ? 'text-destructive' : 'text-foreground'}`}>
              {hasOverdue
                ? `Tienes ${overdueCount} pago${overdueCount > 1 ? 's' : ''} vencido${overdueCount > 1 ? 's' : ''} · $${overdueTotal.toLocaleString('es-CL')}`
                : onlyReview
                  ? 'Pago pendiente de validación'
                  : 'Pagar cuota del mes'}
            </p>
            <p className="text-xs text-muted-foreground font-medium mt-0.5">
              {hasOverdue
                ? onlyReview
                  ? 'Tu último aviso está en revisión. Si tienes dudas por este pago, contacta al club.'
                  : hasPending
                    ? 'Tu aviso anterior sigue en revisión. Ahora puedes pagar la cuota que sigue.'
                    : overdueCount > 1
                      ? 'Se paga una cuota a la vez, empezando por la más antigua.'
                      : 'Págalo aquí para mantener tu acceso al club.'
                : onlyReview
                  ? 'Tu comprobante está siendo revisado por el administrador'
                  : dueCharge
                    ? `${dueCharge.concept} · $${dueCharge.amount.toLocaleString('es-CL')}`
                    : `${planName} · $${planPrice.toLocaleString('es-CL')} / ${({ monthly: 'mes', quarterly: 'trimestre', semiannual: 'semestre', annual: 'año', single: 'pago único' } as Record<string, string>)[planCycle] ?? planCycle}`}
            </p>
          </div>
        </div>

        <button
          onClick={() => setOpen(true)}
          className={`w-full sm:w-auto justify-center shrink-0 h-11 px-6 rounded-lg font-semibold text-xs flex items-center gap-2 transition-colors ${
            hasOverdue
              ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
              : 'bg-primary text-primary-foreground hover:bg-primary/90'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          {onlyReview ? 'Reenviar aviso' : hasOverdue ? 'Pagar Ahora' : 'Pagar Cuota'}
        </button>
      </div>

      {open && (
        <PayNowModal
          planName={planName}
          planPrice={planPrice}
          planCycle={planCycle}
          dueCharge={dueCharge}
          bankInfo={bankInfo}
          enabledMethods={enabledMethods}
          cashInstructions={cashInstructions}
          flowCheckoutUrl={flowCheckoutUrl}
          mercadopagoCheckoutUrl={mercadopagoCheckoutUrl}
          onClose={() => {
            if (mountedRef.current) setOpen(false)
          }}
        />
      )}
    </>
  )
}
