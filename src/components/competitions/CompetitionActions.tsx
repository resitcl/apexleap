'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { deleteCompetition } from '@/lib/actions/competitions'
import { competitionWords, type SportVocab } from '@/lib/sport-vocab'
import { EditCompetitionDialog, type EditableCompetition } from './CompetitionForm'

/** Editar y eliminar, como opciones de «Más» en el detalle. */
export function CompetitionActions({ competition, vocab }: { competition: EditableCompetition; vocab: SportVocab }) {
  const router = useRouter()
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)
  const words = competitionWords(vocab)
  const content = vocab.isTeamSport ? `Sus partidos y ${vocab.rosters.toLowerCase()}` : `Sus ${vocab.rosters.toLowerCase()}`
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setDialog('edit')}><Pencil />Editar {words.one}</Button>
      <Button type="button" variant="outline" onClick={() => setDialog('delete')}><Trash2 />Eliminar {words.one}</Button>
      <EditCompetitionDialog competition={competition} vocab={vocab} open={dialog === 'edit'} onClose={close} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar «${competition.name}»?`}
        description={`${content} no se borran: quedan sin ${words.one}. Esto no se puede deshacer.`}
        action={`Eliminar ${words.one}`}
        destructive
        run={async () => {
          await deleteCompetition(competition.id)
          router.push('/dashboard/competitions')
          router.refresh()
        }}
        done={`${vocab.competition} eliminad${words.o}`}
        failed={`No se pudo eliminar ${words.the}. Inténtalo de nuevo.`}
      />
    </>
  )
}
