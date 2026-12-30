'use client'

import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deleteInventoryItem } from '@/lib/actions/inventory'
import { EditItemForm } from './EditItemForm'
import type { InventoryItem } from './items'

/** Editar (también a quién está asignado) y eliminar un artículo, en el «…» de su fila. */
export function ItemActions({ item, athletes }: { item: InventoryItem; athletes: { id: string; name: string }[] }) {
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <RowMenu
        label={`Acciones para ${item.name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDialog('delete') },
        ]}
      />

      <Dialog open={dialog === 'edit'} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar artículo</DialogTitle>
          </DialogHeader>
          <EditItemForm item={item} athletes={athletes} onDone={close} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar ${item.name}?`}
        description="Se borra del inventario y no se puede deshacer."
        action="Eliminar"
        destructive
        run={() => deleteInventoryItem(item.id)}
        done="Artículo eliminado"
        failed="No se pudo eliminar el artículo. Inténtalo de nuevo."
      />
    </>
  )
}
