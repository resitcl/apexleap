'use client'

import { useState } from 'react'
import { useEffect, useRef } from 'react'
import { PayNowModal } from './PayNowModal'
import { CreditCard, AlertTriangle, Clock, RefreshCw } from 'lucide-react'

interface PayNowButtonProps {
  planName: string
  planPrice: number
  planCycle: string
  /** Cuotas vencidas que el alumno aún no avisa haber pagado. */
  overdueCount: number
  overdueTotal: number
  hasPending: boolean
  /** La cuota que se cobraría ya fue avisada: el club debe confirmarla antes de pagar la siguiente. */
  chargeInReview?: boolean
  /** Cuota que se cobrará (la pendiente más antigua); null si no hay deuda. */
  dueCharge?: { concept: string; amount: number } | null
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

export function PayNowButton({ planName, planPrice, planCycle, overdueCount, overdueTotal, hasPending, chargeInReview = false, dueCharge, bankInfo, enabledMethods, cashInstructions, flowCheckoutUrl, mercadopagoCheckoutUrl }: PayNowButtonProps) {
  const hasOverdue = overdueCount > 0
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
      <div className={`rounded-2xl p-5 sm:p-6 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
        hasOverdue
          ? 'border-destructive/30 bg-destructive/5'
          : 'border-primary/20 bg-primary/5'
      }`}>
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
            hasOverdue ? 'bg-destructive/20' : 'bg-primary/20'
          }`}>
            {hasOverdue
              ? <AlertTriangle className="w-6 h-6 text-destructive" />
              : hasPending
                ? <Clock className="w-6 h-6 text-amber-500" />
                : <RefreshCw className="w-6 h-6 text-primary" />
            }
          </div>
          <div>
            <p className={`font-black text-base tracking-tight ${hasOverdue ? 'text-destructive' : 'text-foreground'}`}>
              {hasOverdue
                ? `Tienes ${overdueCount} pago${overdueCount > 1 ? 's' : ''} vencido${overdueCount > 1 ? 's' : ''} · $${overdueTotal.toLocaleString('es-CL')}`
                : hasPending
                  ? 'Pago pendiente de validación'
                  : 'Pagar cuota del mes'}
            </p>
            <p className="text-xs text-muted-foreground font-medium mt-0.5">
              {hasOverdue
                ? chargeInReview
                  ? 'Ya avisaste la cuota anterior. Cuando el club la confirme, podrás pagar la que sigue.'
                  : overdueCount > 1
                  ? 'Se paga una cuota a la vez, empezando por la más antigua.'
                  : 'Págalo aquí para mantener tu acceso al club.'
                : hasPending
                  ? 'Tu comprobante está siendo revisado por el administrador'
                  : `${planName} · $${planPrice.toLocaleString('es-CL')} / ${({ monthly: 'mes', quarterly: 'trimestre', semiannual: 'semestre', annual: 'año', single: 'pago único' } as Record<string, string>)[planCycle] ?? planCycle}`}
            </p>
          </div>
        </div>

        <button
          onClick={() => setOpen(true)}
          className={`w-full sm:w-auto justify-center shrink-0 h-11 px-6 rounded-xl font-black uppercase tracking-widest text-xs flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-100 ${
            hasOverdue
              ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-[0_0_15px_rgba(239,68,68,0.25)]'
              : 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_15px_rgba(var(--primary),0.25)]'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          {hasOverdue ? (chargeInReview ? 'Reenviar aviso' : 'Pagar Ahora') : hasPending ? 'Enviar otro' : 'Pagar Cuota'}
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
