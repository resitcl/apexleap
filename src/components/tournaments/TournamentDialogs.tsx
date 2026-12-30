'use client'

import { useState, type ComponentProps } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { removeTournament, saveTournament } from '@/lib/actions/tournaments'
import { createEmptyPlacing, type CompetitorDefaults } from '@/lib/martial-arts-tournament-results'
import type { TournamentHistoryEntry } from '@/lib/sport-fields'
import { newTournament, TournamentFields } from './TournamentFields'

type Shared = {
  sportType: string
  /** Con qué compite: su peso, su división y su cinturón. */
  defaults: CompetitorDefaults
  /** De qué alumno son, cuando los anota el equipo. Sin él, son de quien tiene la sesión abierta. */
  athleteId?: string
}

/** Agrega uno que no salió de la lista de Smoothcomp. */
export function AddTournamentButton({ label, sportType, defaults, athleteId, ...look }: Shared & { label: string } & Pick<ComponentProps<typeof Button>, 'variant' | 'size'>) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} {...look}><Plus />{label}</Button>
      <FormDialog open={open} onClose={close} title={label} className="sm:max-w-lg">
        <TournamentForm start={newTournament} sportType={sportType} defaults={defaults} athleteId={athleteId} onClose={close} />
      </FormDialog>
    </>
  )
}

/** «¿Cómo te fue?»: abre el campeonato con un resultado listo para completar. */
export function AddResultButton({ entry, sportType, defaults, athleteId }: Shared & { entry: TournamentHistoryEntry }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Agregar resultado</Button>
      <FormDialog open={open} onClose={close} title={`¿Cómo ${athleteId ? 'le' : 'te'} fue en ${entry.event_name}?`} className="sm:max-w-lg">
        <TournamentForm
          start={() => ({ ...entry, results: [createEmptyPlacing(sportType, defaults)] })}
          sportType={sportType}
          defaults={defaults}
          athleteId={athleteId}
          onClose={close}
        />
      </FormDialog>
    </>
  )
}

export function TournamentMenu({ entry, sportType, defaults, athleteId }: Shared & { entry: TournamentHistoryEntry }) {
  const [open, setOpen] = useState<'edit' | 'remove' | null>(null)
  const close = () => setOpen(null)
  const name = entry.event_name || 'este campeonato'
  return (
    <>
      <RowMenu
        label={`Acciones para ${name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setOpen('edit') },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setOpen('remove') },
        ]}
      />
      <FormDialog open={open === 'edit'} onClose={close} title={entry.event_name || 'Editar'} className="sm:max-w-lg">
        <TournamentForm start={() => entry} sportType={sportType} defaults={defaults} athleteId={athleteId} onClose={close} />
      </FormDialog>
      <ConfirmDialog
        open={open === 'remove'}
        onClose={close}
        title={`¿Eliminar ${name}?`}
        description={`Se borra de ${whose(athleteId)} historial con sus resultados, y no se puede recuperar.`}
        action="Eliminar"
        destructive
        run={async () => {
          const { error } = await removeTournament(entry.id, athleteId)
          if (error) throw new Error(error)
        }}
        done={`Se eliminó de ${whose(athleteId)} historial`}
        failed="No se pudo eliminar. Inténtalo de nuevo."
      />
    </>
  )
}

const whose = (athleteId?: string) => (athleteId ? 'su' : 'tu')

function TournamentForm({ start, sportType, defaults, athleteId, onClose }: Shared & { start: () => TournamentHistoryEntry; onClose: () => void }) {
  const [entry, setEntry] = useState(start)

  async function save() {
    const { error } = await saveTournament(entry, athleteId)
    if (error) throw new Error(error)
    toast.success(`Guardado en ${whose(athleteId)} historial`)
    onClose()
  }

  return (
    <DialogForm run={save} onCancel={onClose} submit="Guardar" failed="No se pudo guardar. Inténtalo de nuevo.">
      <TournamentFields entry={entry} sportType={sportType} defaults={defaults} onChange={setEntry} />
    </DialogForm>
  )
}
