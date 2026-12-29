'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { errorText } from '@/lib/error-text'
import { createRuleException } from '@/lib/actions/rules'
import { getAthleteNames } from '@/lib/actions/athletes'

interface Props {
  ruleId: string
  ruleName: string
  /** Cómo llama el club a un alumno. */
  athleteLabel: string
  /** Hoy en la zona horaria del club, AAAA-MM-DD. */
  today: string
  open: boolean
  onClose: () => void
}

/** Deja a una persona fuera de una regla, con su motivo y, si se quiere, hasta una fecha. */
export function RuleExceptionDialog({ ruleName, open, onClose, ...fields }: Props) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crear excepción</DialogTitle>
          <DialogDescription>La regla «{ruleName}» no se aplicará a esta persona.</DialogDescription>
        </DialogHeader>
        <ExceptionFields {...fields} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function ExceptionFields({ ruleId, athleteLabel, today, onClose }: Omit<Props, 'ruleName' | 'open'>) {
  const [saving, setSaving] = useState(false)
  const [athletes, setAthletes] = useState<{ id: string; name: string }[] | null>(null)
  const [form, setForm] = useState({ athleteId: '', reason: '', expiresAt: '' })

  useEffect(() => {
    getAthleteNames()
      .then((all) => setAthletes(all.filter((a) => a.status === 'active')))
      .catch(() => toast.error('No se pudo cargar la lista de personas. Cierra esta ventana y vuelve a abrirla.'))
  }, [])

  function set(k: string, v: string) { setForm((p) => ({ ...p, [k]: v })) }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.reason.trim()) { toast.error('Escribe el motivo'); return }
    setSaving(true)
    try {
      await createRuleException({
        ruleId,
        athleteId: form.athleteId,
        reason: form.reason.trim(),
        expiresAt: form.expiresAt || null,
      })
      toast.success('Excepción creada')
      onClose()
    } catch (err) {
      const failed = 'No se pudo crear la excepción. Inténtalo de nuevo.'
      const text = errorText(err, failed)
      toast.error(text === 'tabla_no_existe' ? failed : text)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="exception-athlete">{athleteLabel}</Label>
        <select
          id="exception-athlete"
          required
          value={form.athleteId}
          onChange={(e) => set('athleteId', e.target.value)}
          disabled={!athletes}
          className="field w-full"
        >
          <option value="">{athletes ? 'Elige a una persona' : 'Cargando…'}</option>
          {athletes?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="exception-reason">Motivo</Label>
        <textarea
          id="exception-reason"
          required
          rows={3}
          value={form.reason}
          onChange={(e) => set('reason', e.target.value)}
          placeholder="Ej.: acuerdo de pago en curso"
          className="field field-area w-full"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="exception-until">Hasta (opcional)</Label>
        <Input id="exception-until" type="date" min={today} value={form.expiresAt} onChange={(e) => set('expiresAt', e.target.value)} />
        <p className="text-xs text-muted-foreground">Sin fecha, la excepción no vence.</p>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving || !athletes}>{saving ? 'Creando…' : 'Crear excepción'}</Button>
      </DialogFooter>
    </form>
  )
}
