'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deletePlan } from '@/lib/actions/plans'

/**
 * Editar y eliminar un plan.
 *
 * La base no deja borrar un plan que alguien tiene o tuvo: sus suscripciones y pagos lo necesitan. En
 * ese caso se explica y se ofrece lo que sí sirve, que es dejar de venderlo.
 */
export function PlanActions({ id, name, used }: { id: string; name: string; used: boolean }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const edit = `/dashboard/plans/${id}/edit`

  return (
    <>
      <RowMenu
        label={`Acciones para ${name}`}
        items={[
          { label: 'Editar', icon: Pencil, href: edit },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setOpen(true) },
        ]}
      />

      <Dialog open={open && used} onOpenChange={(next) => { if (!next) close() }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{name} no se puede eliminar</DialogTitle>
            <DialogDescription>
              Hay suscripciones con este plan y perderían su historial. Si ya no lo vendes, edítalo y desmarca «Activo».
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cerrar</Button>
            <Button asChild><Link href={edit}>Editar plan</Link></Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={open && !used}
        onClose={close}
        title={`¿Eliminar ${name}?`}
        description="Nadie tiene este plan. No se puede deshacer."
        action="Eliminar"
        destructive
        run={() => deletePlan(id)}
        done="Plan eliminado"
        failed="No se pudo eliminar. Si el plan tiene pagos registrados, edítalo y desmarca «Activo»."
      />
    </>
  )
}
