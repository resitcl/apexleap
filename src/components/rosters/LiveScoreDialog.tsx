'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/page-kit'
import { updateRosterScore } from '@/lib/actions/rosters'
import { LIVE_STATUSES, type LiveScore } from './live-score'

type Props = {
  rosterId: string
  competitionId: string
  clubName: string
  opponent: string | null
  score: LiveScore | null
}

export function LiveScoreDialog({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Marcador en vivo"
      description="Lo ve cada persona citada. El resultado oficial se anota en el partido."
    >
      <LiveScoreForm {...props} onClose={onClose} />
    </FormDialog>
  )
}

function LiveScoreForm({ rosterId, competitionId, clubName, opponent, score, onClose }: Props & { onClose: () => void }) {
  const router = useRouter()
  const [home, setHome] = useState(score?.home ?? 0)
  const [away, setAway] = useState(score?.away ?? 0)
  const [status, setStatus] = useState(score?.status ?? 'upcoming')

  async function save() {
    await updateRosterScore({ rosterId, competitionId, homeScore: home, awayScore: away, status })
    toast.success('Marcador actualizado')
    onClose()
    router.refresh()
  }

  return (
    <DialogForm run={save} failed="No se pudo guardar el marcador. Inténtalo de nuevo." submit="Guardar" onCancel={onClose}>
      <div role="group" aria-label="Estado" className="flex flex-wrap gap-2">
        {LIVE_STATUSES.map((s) => (
          <button key={s.value} type="button" aria-pressed={status === s.value} onClick={() => setStatus(s.value)} className={chipClass(status === s.value)}>
            {s.label}
          </button>
        ))}
      </div>
      <Counter name={clubName} value={home} onChange={setHome} />
      <Counter name={opponent ?? 'Rival'} value={away} onChange={setAway} />
    </DialogForm>
  )
}

function Counter({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  return (
    <div role="group" aria-label={`Marcador de ${name}`} className="mt-4 flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      <Button type="button" variant="outline" size="icon" aria-label="Restar 1" disabled={value === 0} onClick={() => onChange(value - 1)}><Minus /></Button>
      <output className="w-14 text-center text-2xl font-semibold tabular-nums">{value}</output>
      <Button type="button" variant="outline" size="icon" aria-label="Sumar 1" onClick={() => onChange(value + 1)}><Plus /></Button>
    </div>
  )
}
