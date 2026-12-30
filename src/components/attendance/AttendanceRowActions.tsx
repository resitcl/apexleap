'use client'

import { useState } from 'react'
import { CircleX, MessageSquareText } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RowMenu } from '@/components/ui/row-menu'
import { justifyAttendance, markAttendanceInvalid } from '@/lib/actions/attendance'

/** Corregir una asistencia ya registrada: dejar un motivo o quitarle la validez. */
export function AttendanceRowActions({ attendanceId, name, isValid, notes }: {
  attendanceId: string
  name: string
  isValid: boolean
  notes: string | null
}) {
  const [dialog, setDialog] = useState<'justify' | 'invalidate' | null>(null)
  const [reason, setReason] = useState(notes ?? '')
  const [loading, setLoading] = useState(false)
  const close = () => setDialog(null)

  async function handleJustify() {
    setLoading(true)
    try {
      await justifyAttendance({ attendanceId, reason: reason.trim() })
      toast.success('Asistencia justificada')
      close()
    } catch {
      toast.error('No se pudo guardar el motivo. Inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <RowMenu
        label={`Corregir la asistencia de ${name}`}
        items={[
          { label: 'Justificar', icon: MessageSquareText, onSelect: () => setDialog('justify') },
          isValid && { label: 'Marcar como no válida', icon: CircleX, onSelect: () => setDialog('invalidate'), destructive: true },
        ]}
      />

      <Dialog open={dialog === 'justify'} onOpenChange={close}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Justificar asistencia de {name}</DialogTitle>
            <DialogDescription>
              {isValid ? 'El motivo queda anotado junto a la asistencia.' : 'Queda anotado el motivo y la asistencia vuelve a contar.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={`reason-${attendanceId}`}>Motivo</Label>
            <textarea
              id={`reason-${attendanceId}`}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej.: llegó sin su celular"
              className="field field-area w-full resize-none"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={loading}>Cancelar</Button>
            <Button type="button" onClick={handleJustify} disabled={loading || !reason.trim()}>{loading ? 'Guardando…' : 'Justificar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === 'invalidate'}
        onClose={close}
        title={`¿Marcar como no válida la asistencia de ${name}?`}
        description="Deja de contar en las estadísticas. Si te equivocas, justifícala y vuelve a contar."
        action="Marcar como no válida"
        destructive
        run={() => markAttendanceInvalid({ attendanceId })}
        done="Asistencia marcada como no válida"
        failed="No se pudo cambiar la asistencia. Inténtalo de nuevo."
      />
    </>
  )
}
