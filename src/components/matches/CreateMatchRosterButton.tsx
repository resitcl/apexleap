'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { errorText } from '@/lib/error-text'
import { Button } from '@/components/ui/button'
import { createRoster } from '@/lib/actions/rosters'
import type { SportVocab } from '@/lib/sport-vocab'
import type { EditableMatchRow } from './EditMatchDialog'

/** Crea la nómina con los datos del partido, sin preguntar nada más. */
export function CreateMatchRosterButton({ match, vocab }: { match: EditableMatchRow; vocab: SportVocab }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const noun = vocab.roster.toLowerCase()

  async function create() {
    setBusy(true)
    try {
      await createRoster({
        competitionId: match.competition_id,
        name: `${vocab.roster} vs. ${match.opponent?.trim() || 'rival'}`,
        matchDate: match.match_date,
        matchTime: match.match_time ?? null,
        opponent: match.opponent,
        venue: match.location,
        matchId: match.id,
      })
      toast.success(`${vocab.roster} creada. Ya puedes citar.`)
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, `No se pudo crear la ${noun}. Inténtalo de nuevo.`))
    }
    setBusy(false)
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={create} disabled={busy} className="max-md:h-11">
      <Plus />{busy ? 'Creando…' : `Crear ${noun}`}
    </Button>
  )
}
