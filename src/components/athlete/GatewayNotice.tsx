import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/page-kit'

/** Cómo terminó un pago en línea, al volver de la pasarela. */
export function GatewayNotice({ gateway, state, reason, onClose }: {
  gateway: string
  /** «paid», «pending» o cualquier otro valor si falló. */
  state: string
  reason: string | null
  onClose: () => void
}) {
  const paid = state === 'paid'
  const pending = state === 'pending'

  return (
    <div role="status">
      <Callout tone={paid ? 'success' : pending ? 'warning' : 'danger'}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {paid ? `Pago confirmado por ${gateway}` : pending ? 'Pago en validación' : 'Pago no confirmado'}
            </p>
            <p className="text-foreground">
              {paid
                ? 'Tu pago fue procesado exitosamente. La suscripción ya está activa.'
                : pending
                  ? `Estamos esperando la confirmación final de ${gateway}. Esto puede tardar algunos segundos.`
                  : 'El pago no pudo ser verificado. Si realizaste el pago, puede tardar unos minutos en reflejarse.'}
            </p>
            {reason && <p className="mt-1 text-xs break-words text-muted-foreground">Ref: {reason}</p>}
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar aviso" className="-mt-1.5 -mr-2">
            <X />
          </Button>
        </div>
      </Callout>
    </div>
  )
}
