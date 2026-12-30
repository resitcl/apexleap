'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { CalendarRange, CircleX, Pause, Play, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RowMenu } from '@/components/ui/row-menu'
import { renewSubscription, updateSubscriptionDates, updateSubscriptionStatus } from '@/lib/actions/subscriptions'

interface Props {
  id: string
  status: string
  endDate: string | null
  currentPeriodEnd: string | null
  person: string
  plan: string | undefined
}

/** Todo lo que se puede hacer con una suscripción, en el «…» de su fila. */
export function SubscriptionActions({ id, status, endDate, currentPeriodEnd, person, plan }: Props) {
  const [dialog, setDialog] = useState<'dates' | 'renew' | 'cancel' | null>(null)
  const close = () => setDialog(null)
  const ofPlan = plan ? ` de ${plan}` : ''
  const unconfirmed = status === 'pending_payment'

  async function setStatus(next: 'active' | 'paused') {
    const saving = toast.loading(next === 'active' ? 'Activando…' : 'Pausando…')
    try {
      await updateSubscriptionStatus(id, next)
      toast.success(next === 'active' ? 'Suscripción activada' : 'Suscripción pausada', { id: saving })
    } catch {
      toast.error('No se pudo cambiar la suscripción. Inténtalo de nuevo.', { id: saving })
    }
  }

  return (
    <>
      <RowMenu
        label={`Acciones para la suscripción de ${person}`}
        items={[
          { label: 'Cambiar vencimiento', icon: CalendarRange, onSelect: () => setDialog('dates') },
          (status === 'expired' || status === 'cancelled') && { label: 'Renovar desde hoy', icon: RotateCcw, onSelect: () => setDialog('renew') },
          (status === 'paused' || status === 'expired') && { label: 'Activar', icon: Play, onSelect: () => setStatus('active') },
          status === 'active' && { label: 'Pausar', icon: Pause, onSelect: () => setStatus('paused') },
          (status === 'active' || status === 'paused' || unconfirmed) && {
            label: unconfirmed ? 'Cancelar inscripción' : 'Cancelar suscripción', icon: CircleX, destructive: true, onSelect: () => setDialog('cancel'),
          },
        ]}
      />

      <ConfirmDialog
        open={dialog === 'renew'}
        onClose={close}
        title={`¿Renovar la suscripción de ${person}?`}
        description={`Se crea una suscripción nueva${ofPlan}, activa desde hoy. Si ya tiene otra activa, esta la reemplaza.`}
        action="Renovar"
        run={() => renewSubscription(id)}
        done="Suscripción renovada"
        failed="No se pudo renovar la suscripción. Inténtalo de nuevo."
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={close}
        title={`¿Cancelar la ${unconfirmed ? 'inscripción' : 'suscripción'} de ${person}?`}
        description={unconfirmed
          ? 'Hazlo si su pago no llegó. Se anula también el cobro y podrá elegir un plan de nuevo.'
          : `Se dejan de generar las cuotas${ofPlan}. Los pagos que ya existen siguen igual.`}
        action={unconfirmed ? 'Cancelar inscripción' : 'Cancelar suscripción'}
        dismiss="Volver"
        destructive
        run={() => updateSubscriptionStatus(id, 'cancelled')}
        done={unconfirmed ? 'Inscripción cancelada' : 'Suscripción cancelada'}
        failed="No se pudo cancelar. Inténtalo de nuevo."
      />
      <Dialog open={dialog === 'dates'} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent className="sm:max-w-md">
          <DatesForm id={id} person={person} endDate={endDate} currentPeriodEnd={currentPeriodEnd} onClose={close} />
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Va aparte para que cada vez que se abre parta con las fechas guardadas. */
function DatesForm({ id, person, endDate, currentPeriodEnd, onClose }: Pick<Props, 'id' | 'person' | 'endDate' | 'currentPeriodEnd'> & { onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [end, setEnd] = useState(endDate?.slice(0, 10) ?? '')
  const [paidUntil, setPaidUntil] = useState((currentPeriodEnd ?? endDate)?.slice(0, 10) ?? '')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await updateSubscriptionDates(id, { end_date: end || null, current_period_end: paidUntil || null })
      toast.success('Vencimiento actualizado')
      onClose()
    } catch {
      toast.error('No se pudieron guardar las fechas. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Cambiar vencimiento</DialogTitle>
        <DialogDescription>Suscripción de {person}. Sirve para corregir cuotas atrasadas o acuerdos especiales.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-end`}>La suscripción vence el</Label>
        <input id={`${id}-end`} type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="field w-full" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-paid`}>Está pagada hasta el</Label>
        <input id={`${id}-paid`} type="date" value={paidUntil} onChange={(e) => setPaidUntil(e.target.value)} className="field w-full" />
        <p className="text-xs text-muted-foreground">Casi siempre es la misma fecha. Déjala vacía solo si no corresponde.</p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}
