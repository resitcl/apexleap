'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deleteSchedule } from '@/lib/actions/schedules'

type Props = { scheduleId: string; name: string }

/** Menú «…» de una clase en la lista. */
export function ScheduleRowActions({ scheduleId, name }: Props) {
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <RowMenu
        label={`Acciones de ${name}`}
        items={[
          { label: 'Editar', icon: Pencil, href: `/dashboard/calendar/${scheduleId}/edit` },
          { label: 'Eliminar', icon: Trash2, onSelect: () => setDeleting(true), destructive: true },
        ]}
      />
      <DeleteDialog name={name} open={deleting} onClose={() => setDeleting(false)} run={() => deleteSchedule(scheduleId)} />
    </>
  )
}

/** Eliminar desde la página de la clase, que al terminar ya no existe: vuelve al calendario. */
export function DeleteScheduleButton({ scheduleId, name }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}><Trash2 />Eliminar clase</Button>
      <DeleteDialog
        name={name}
        open={open}
        onClose={() => setOpen(false)}
        run={async () => {
          await deleteSchedule(scheduleId)
          router.push('/dashboard/calendar')
        }}
      />
    </>
  )
}

function DeleteDialog({ name, ...props }: { name: string; open: boolean; onClose: () => void; run: () => Promise<unknown> }) {
  return (
    <ConfirmDialog
      title={`¿Eliminar ${name}?`}
      description="Deja de aparecer en el calendario y en el portal. La asistencia ya registrada se conserva."
      action="Eliminar clase"
      destructive
      done="Clase eliminada"
      failed="No se pudo eliminar la clase. Inténtalo de nuevo."
      {...props}
    />
  )
}
