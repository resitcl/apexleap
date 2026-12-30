'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Callout } from '@/components/ui/page-kit'
import { sendPaymentRequest } from '@/lib/actions/communications'
import { errorText } from '@/lib/error-text'
import { formatMoney } from '@/lib/format'
import { reminderAge, type LastReminder } from '@/lib/payment-reminders'

type Props = {
  athleteId: string
  person: string
  /** Lo que debe y ya venció. */
  debt?: number
  lastReminder?: LastReminder | null
}

/** Envía por correo el cobro de lo que alguien debe. */
export function PaymentRequestDialog({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <RequestForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function RequestForm({ athleteId, person, debt = 0, lastReminder, onClose }: Props & { onClose: () => void }) {
  const router = useRouter()
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)

  async function send(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const result = await sendPaymentRequest(athleteId, note)
      if (result.ok) {
        toast.success(`Cobro enviado a ${person}`)
        onClose()
        router.refresh()
        return
      }
      toast.error(result.error ?? 'No se pudo enviar el cobro. Inténtalo de nuevo.')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo enviar el cobro. Inténtalo de nuevo.'))
    }
    setSending(false)
  }

  return (
    <form onSubmit={send} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Solicitar pago</DialogTitle>
        <DialogDescription>
          {person} recibirá un correo con el monto pendiente{debt > 0 && ` (debe ${formatMoney(debt)})`} y un botón para pagar desde su portal.
        </DialogDescription>
      </DialogHeader>
      {lastReminder && (
        <Callout>
          El último cobro se envió {reminderAge(lastReminder.sentAt)}
          {lastReminder.source === 'cron' && ', de forma automática'}
          {lastReminder.sentCount > 1 && `. En total van ${lastReminder.sentCount}`}.
        </Callout>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor={`${athleteId}-note`}>Nota para {person.split(' ')[0]} (opcional)</Label>
        <textarea
          id={`${athleteId}-note`}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Por ejemplo: recuerda ponerte al día antes del viernes."
          className="field field-area w-full resize-none"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={sending}>Cancelar</Button>
        <Button type="submit" disabled={sending}>{sending ? 'Enviando…' : 'Enviar cobro'}</Button>
      </DialogFooter>
    </form>
  )
}
