'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { reviewEnrollment } from '@/lib/actions/athlete-enrollment'
import { errorText } from '@/lib/error-text'

type Decision = 'approved' | 'rejected'

const COPY = {
  approved: {
    title: (name: string) => `¿Aprobar a ${name}?`,
    effect: 'Le escribiremos para que elija su plan y pague.',
    label: 'Mensaje (opcional)',
    placeholder: 'Ej.: ¡Te damos la bienvenida! Te esperamos en la clase del lunes.',
    action: 'Aprobar',
    done: (name: string) => `${name} ya puede elegir su plan`,
  },
  rejected: {
    title: (name: string) => `¿Rechazar a ${name}?`,
    effect: 'Le escribiremos para contarle la decisión.',
    label: 'Motivo (opcional)',
    placeholder: 'Ej.: Por ahora no tenemos cupos en ese horario.',
    action: 'Rechazar',
    done: (name: string) => `Rechazaste la solicitud de ${name}`,
  },
}

/** Aprobar o rechazar a quien pidió entrar al club. */
export function EnrollmentReviewActions({ athleteId, name, hasEmail }: { athleteId: string; name: string; hasEmail: boolean }) {
  const [decision, setDecision] = useState<Decision | null>(null)
  const close = () => setDecision(null)

  return (
    <>
      <div className="flex gap-2 max-md:[&>*]:flex-1">
        <Button type="button" variant="outline" onClick={() => setDecision('rejected')}>Rechazar</Button>
        <Button type="button" onClick={() => setDecision('approved')}>Aprobar</Button>
      </div>
      <Dialog open={!!decision} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent className="sm:max-w-md">
          {decision && <ReviewForm athleteId={athleteId} name={name} hasEmail={hasEmail} decision={decision} onClose={close} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

function ReviewForm({ athleteId, name, hasEmail, decision, onClose }: {
  athleteId: string
  name: string
  hasEmail: boolean
  decision: Decision
  onClose: () => void
}) {
  const router = useRouter()
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const copy = COPY[decision]

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await reviewEnrollment(athleteId, decision, notes.trim() || undefined)
      toast.success(copy.done(name))
      onClose()
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar tu decisión. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{copy.title(name)}</DialogTitle>
        <DialogDescription>{hasEmail ? copy.effect : 'No dejó un correo, así que tendrás que avisarle por otro medio.'}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="review-notes">{copy.label}</Label>
        <textarea
          id="review-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={copy.placeholder}
          rows={3}
          className="field field-area w-full resize-none"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" variant={decision === 'rejected' ? 'destructive' : 'default'} disabled={saving}>
          {saving ? 'Guardando…' : copy.action}
        </Button>
      </DialogFooter>
    </form>
  )
}
