'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { updateMatch } from '@/lib/actions/matches'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { MatchFields, formToMatch, matchToForm } from './MatchFields'
import type { MatchInfo } from './match-info'

export type EditableMatchRow = MatchInfo & {
  id: string
  competition_id: string | null
  opponent: string | null
  notes: string | null
}

export function EditMatchDialog({ match, open, onClose }: { match: EditableMatchRow; open: boolean; onClose: () => void }) {
  return (
    <FormDialog open={open} onClose={onClose} title="Editar partido">
      <EditMatchForm match={match} onClose={onClose} />
    </FormDialog>
  )
}

function EditMatchForm({ match, onClose }: { match: EditableMatchRow; onClose: () => void }) {
  const router = useRouter()
  const [form, setForm] = useState(() => matchToForm(match))

  async function save() {
    if (!form.opponent.trim()) throw new Error('Escribe el nombre del rival.')
    await updateMatch(match.id, match.competition_id, formToMatch(form))
    toast.success('Partido actualizado')
    onClose()
    router.refresh()
  }

  return (
    <DialogForm run={save} failed="No se pudo guardar el partido. Inténtalo de nuevo." submit="Guardar" onCancel={onClose}>
      <MatchFields form={form} onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))} />
    </DialogForm>
  )
}
