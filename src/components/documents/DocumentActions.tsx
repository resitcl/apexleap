'use client'

import { useState } from 'react'
import { ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deleteDocument } from '@/lib/actions/documents'
import type { ClubDocument } from './documents'
import { EditDocumentForm } from './EditDocumentForm'

/** Abrir, editar (también de quién es) y eliminar un documento, en el «…» de su fila. */
export function DocumentActions({ doc, athletes, athleteLabel }: {
  doc: ClubDocument
  athletes: { id: string; name: string }[]
  athleteLabel: string
}) {
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)
  const url = doc.file_url

  return (
    <>
      <RowMenu
        label={`Acciones para ${doc.name}`}
        items={[
          !!url && { label: 'Abrir archivo', icon: ExternalLink, onSelect: () => window.open(url, '_blank', 'noopener,noreferrer') },
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDialog('delete') },
        ]}
      />

      <Dialog open={dialog === 'edit'} onOpenChange={(open) => { if (!open) close() }}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar documento</DialogTitle>
          </DialogHeader>
          <EditDocumentForm doc={doc} athletes={athletes} athleteLabel={athleteLabel} onDone={close} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar ${doc.name}?`}
        description={doc.athletes ? `Es de ${doc.athletes.name}. No se puede deshacer.` : 'No se puede deshacer.'}
        action="Eliminar"
        destructive
        run={() => deleteDocument(doc.id)}
        done="Documento eliminado"
        failed="No se pudo eliminar el documento. Inténtalo de nuevo."
      />
    </>
  )
}
