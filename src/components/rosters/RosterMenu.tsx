'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Pencil, Timer, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deleteRoster } from '@/lib/actions/rosters'
import type { SportVocab } from '@/lib/sport-vocab'
import { exportRoster } from './export-roster'
import type { LiveScore } from './live-score'
import { LiveScoreDialog } from './LiveScoreDialog'
import { EditRosterDialog, type EditableRoster } from './RosterForm'
import type { RosterPerson } from './RosterPeople'

export function RosterMenu({ roster, people, competitionName, live, vocab }: {
  roster: EditableRoster
  people: RosterPerson[]
  competitionName: string | null
  /** El marcador en vivo se lleva desde el detalle de la competencia. */
  live?: { competitionId: string; clubName: string; score: LiveScore | null }
  vocab: SportVocab
}) {
  const router = useRouter()
  const [dialog, setDialog] = useState<'edit' | 'score' | 'delete' | null>(null)
  const close = () => setDialog(null)
  const noun = vocab.roster.toLowerCase()

  return (
    <>
      <RowMenu
        label={`Acciones de ${roster.name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          live && { label: 'Marcador en vivo', icon: Timer, onSelect: () => setDialog('score') },
          { label: 'Exportar', icon: Download, onSelect: () => exportRoster(roster, people, competitionName) },
          { label: 'Eliminar', icon: Trash2, onSelect: () => setDialog('delete'), destructive: true },
        ]}
      />
      <EditRosterDialog roster={roster} vocab={vocab} open={dialog === 'edit'} onClose={close} />
      {live && <LiveScoreDialog {...live} rosterId={roster.id} opponent={roster.opponent} open={dialog === 'score'} onClose={close} />}
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar «${roster.name}»?`}
        description="Se borra también la lista de citados y no se puede deshacer."
        action={`Eliminar ${noun}`}
        destructive
        run={async () => {
          await deleteRoster(roster.id, roster.competition_id ?? undefined)
          router.refresh()
        }}
        done={`${vocab.roster} eliminada`}
        failed={`No se pudo eliminar la ${noun}. Inténtalo de nuevo.`}
      />
    </>
  )
}
