'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { classesByProximity, type ScheduleOption } from '@/components/attendance/class-options'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { checkIn } from '@/lib/actions/attendance'
import { errorText } from '@/lib/error-text'

type Props = { athleteId: string; person: string; classes: ScheduleOption[]; timeZone: string }

/** Marcar la asistencia de hoy de una persona. Para otra fecha está «Tomar asistencia», en Clases. */
export function CheckInDialog({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <CheckInForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function CheckInForm({ athleteId, person, classes, timeZone, onClose }: Props & { onClose: () => void }) {
  const [options] = useState(() => classesByProximity(classes, timeZone))
  const [scheduleId, setScheduleId] = useState(options[0]?.id ?? '')
  const [saving, setSaving] = useState(false)
  const option = options.find((o) => o.id === scheduleId)

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await checkIn({ athleteId, scheduleId })
      toast.success(`Asistencia de ${person} registrada`)
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo registrar. Revisa si ya marcó asistencia hoy en esa clase.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Marcar asistencia</DialogTitle>
        <DialogDescription>{option ? `${person} queda presente con fecha de hoy.` : 'La asistencia se registra en una clase, y el club aún no tiene ninguna.'}</DialogDescription>
      </DialogHeader>
      {option && (
        <div className="grid gap-1.5">
          <Label htmlFor="profile-class">Clase</Label>
          <select id="profile-class" value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} className="field w-full">
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          {!option.isToday && <p className="text-warning">Hoy no hay esta clase.</p>}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{option ? 'Cancelar' : 'Cerrar'}</Button>
        {option && <Button type="submit" disabled={saving}>{saving ? 'Registrando…' : 'Marcar asistencia'}</Button>}
      </DialogFooter>
    </form>
  )
}
