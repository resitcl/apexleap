'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { Button } from '@/components/ui/button'
import { deleteMatch } from '@/lib/actions/matches'
import { EditMatchDialog, type EditableMatchRow } from './EditMatchDialog'

type OpenDialog = 'edit' | 'delete'

/** Editar y eliminar, en el «…» de una fila. */
export function MatchRowMenu({ match }: { match: EditableMatchRow }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  return (
    <>
      <RowMenu
        label={`Acciones del partido con ${match.opponent ?? 'rival por definir'}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: 'Eliminar', icon: Trash2, onSelect: () => setDialog('delete'), destructive: true },
        ]}
      />
      <MatchDialogs match={match} dialog={dialog} onClose={() => setDialog(null)} />
    </>
  )
}

/** Lo mismo, como opciones de «Más» en el detalle. Al eliminar vuelve a la lista. */
export function MatchPageActions({ match }: { match: EditableMatchRow }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setDialog('edit')}><Pencil />Editar partido</Button>
      <Button type="button" variant="outline" onClick={() => setDialog('delete')}><Trash2 />Eliminar partido</Button>
      <MatchDialogs match={match} dialog={dialog} onClose={() => setDialog(null)} redirectTo="/dashboard/matches" />
    </>
  )
}

function MatchDialogs({ match, dialog, onClose, redirectTo }: {
  match: EditableMatchRow
  dialog: OpenDialog | null
  onClose: () => void
  redirectTo?: string
}) {
  const router = useRouter()
  return (
    <>
      <EditMatchDialog match={match} open={dialog === 'edit'} onClose={onClose} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={onClose}
        title={`¿Eliminar el partido con ${match.opponent ?? 'rival por definir'}?`}
        description="Se borran también sus estadísticas y no se puede deshacer. La lista de citados no se borra."
        action="Eliminar partido"
        destructive
        run={async () => {
          await deleteMatch(match.id, match.competition_id)
          if (redirectTo) router.push(redirectTo)
          router.refresh()
        }}
        done="Partido eliminado"
        failed="No se pudo eliminar el partido. Inténtalo de nuevo."
      />
    </>
  )
}
