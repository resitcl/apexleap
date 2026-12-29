'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sendMessageToAthlete } from '@/lib/actions/communications'
import { errorText } from '@/lib/error-text'

type Props = { athleteId: string; person: string; email: string }

/** Escribirle un correo a una sola persona. Para varias está Comunicación. */
export function MessageDialog({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <MessageForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function MessageForm({ athleteId, person, email, onClose }: Props & { onClose: () => void }) {
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)

  async function send(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const result = await sendMessageToAthlete(athleteId, { subject, body })
      if (result.ok) {
        toast.success(`Mensaje enviado a ${person}`)
        onClose()
        return
      }
      toast.error(result.error ?? 'No se pudo enviar el mensaje. Inténtalo de nuevo.')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo enviar el mensaje. Inténtalo de nuevo.'))
    }
    setSending(false)
  }

  return (
    <form onSubmit={send} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Enviar mensaje</DialogTitle>
        <DialogDescription>{person} lo recibirá por correo en {email}.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="message-subject">Asunto</Label>
        <Input id="message-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="message-body">Mensaje</Label>
        <textarea id="message-body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} required className="field field-area w-full resize-none" />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={sending}>Cancelar</Button>
        <Button type="submit" disabled={sending || !subject.trim() || !body.trim()}>{sending ? 'Enviando…' : 'Enviar mensaje'}</Button>
      </DialogFooter>
    </form>
  )
}
