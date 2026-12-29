'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sendClubInvitationEmail } from '@/lib/actions/athletes'
import { errorText } from '@/lib/error-text'

const FAILED = 'No se pudo enviar la invitación. Inténtalo de nuevo.'

/** Invita a alguien que todavía no tiene ficha a inscribirse en el club. */
export function SendInvitationDialog() {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)

  async function send(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const result = await sendClubInvitationEmail(email.trim())
      if (result.ok) {
        toast.success(`Invitación enviada a ${email.trim()}`)
        // Queda abierto y vacío, para invitar a la siguiente persona.
        setEmail('')
      } else {
        toast.error(result.error || FAILED)
      }
    } catch (err) {
      toast.error(errorText(err, FAILED))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline"><Mail />Invitar por correo</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={send} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Invitar por correo</DialogTitle>
            <DialogDescription>Le llegará un enlace para crear su cuenta e inscribirse en tu club.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="invite-email">Correo</Label>
            <Input
              id="invite-email"
              type="email"
              required
              autoComplete="off"
              placeholder="nombre@ejemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cerrar</Button>
            <Button type="submit" disabled={sending}>{sending ? 'Enviando…' : 'Enviar invitación'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
