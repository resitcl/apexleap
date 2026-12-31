'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Pencil, Power } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { updateSchedule } from '@/lib/actions/schedules'
import { errorText } from '@/lib/error-text'

type Props = { scheduleId: string; name: string }

/** Menú «…» de una clase en la lista. */
export function ScheduleRowActions({ scheduleId, name }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <RowMenu
        label={`Acciones de ${name}`}
        items={[
          { label: 'Editar', icon: Pencil, href: `/dashboard/calendar/${scheduleId}/edit` },
          { label: 'Desactivar', icon: Power, onSelect: () => setOpen(true) },
        ]}
      />
      <DeactivateDialog scheduleId={scheduleId} name={name} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function DeactivateScheduleButton({ scheduleId, name }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}><Power />Desactivar clase</Button>
      <DeactivateDialog scheduleId={scheduleId} name={name} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function DeactivateDialog({ scheduleId, name, open, onClose }: Props & { open: boolean; onClose: () => void }) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Desactivar ${name}?`}
      description="Deja de aparecer en el calendario y en el portal. La asistencia ya registrada se conserva, y puedes reactivarla cuando quieras."
      action="Desactivar clase"
      run={() => updateSchedule(scheduleId, { is_active: false })}
      done="Clase desactivada"
      failed="No se pudo desactivar la clase. Inténtalo de nuevo."
    />
  )
}

/** Vuelve a dictar una clase. No pregunta antes, porque se deshace igual de fácil. */
export function ReactivateScheduleButton({ scheduleId, name, inRow }: Props & { inRow?: boolean }) {
  const [saving, setSaving] = useState(false)

  async function reactivate() {
    setSaving(true)
    try {
      await updateSchedule(scheduleId, { is_active: true })
      toast.success(`${name} vuelve a estar en el calendario`)
    } catch (err) {
      toast.error(errorText(err, 'No se pudo reactivar la clase. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Button
      type="button"
      variant={inRow ? 'outline' : 'default'}
      size={inRow ? 'sm' : 'default'}
      disabled={saving}
      onClick={reactivate}
      aria-label={inRow ? `Reactivar ${name}` : undefined}
      className={inRow ? 'max-md:h-11' : undefined}
    >
      <Power />
      {saving ? 'Reactivando…' : 'Reactivar'}
    </Button>
  )
}
