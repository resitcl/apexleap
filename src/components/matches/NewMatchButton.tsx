'use client'

import { useEffect, useState, type ComponentProps } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { getCategories } from '@/lib/actions/categories'
import { getCompetitions } from '@/lib/actions/competitions'
import { createMatch } from '@/lib/actions/matches'
import type { SportVocab } from '@/lib/sport-vocab'
import { CallUpForm } from './CallUpForm'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { MatchFields, emptyMatch, formToMatch } from './MatchFields'

type Created = { rosterId: string; opponent: string; competitionId: string | null }
type Option = { id: string; name: string }

/**
 * Crea un partido y después ofrece citar. No va dentro de un `EmptyState`: al crear el primer partido
 * ese aviso desaparece y se llevaría la ventana antes del segundo paso.
 */
export function NewMatchButton({ today, vocab, competitionId, variant }: {
  /** Fecha de hoy en el club, YYYY-MM-DD. */
  today: string
  vocab: SportVocab
  /** Si se omite, se elige en el formulario. */
  competitionId?: string
  variant?: ComponentProps<typeof Button>['variant']
}) {
  const [open, setOpen] = useState(false)
  const [created, setCreated] = useState<Created | null>(null)
  const close = () => setOpen(false)

  return (
    <>
      <Button type="button" variant={variant} onClick={() => { setCreated(null); setOpen(true) }}>
        <Plus />Nuevo partido
      </Button>
      <FormDialog
        open={open}
        onClose={close}
        title={created ? `Citar ${vocab.athletes.toLowerCase()}` : 'Nuevo partido'}
        description={created ? `El partido con ${created.opponent} ya quedó creado. Puedes citar ahora o más tarde.` : undefined}
      >
        {created
          ? <CallUpForm rosterId={created.rosterId} competitionId={created.competitionId} vocab={vocab} onClose={close} />
          : <NewMatchForm today={today} vocab={vocab} competitionId={competitionId} onClose={close} onCreated={setCreated} />}
      </FormDialog>
    </>
  )
}

function NewMatchForm({ today, vocab, competitionId, onClose, onCreated }: {
  today: string
  vocab: SportVocab
  competitionId?: string
  onClose: () => void
  onCreated: (match: Created) => void
}) {
  const [form, setForm] = useState(() => emptyMatch(today))
  const [competition, setCompetition] = useState(competitionId ?? '')
  const [category, setCategory] = useState('')
  const [competitions, setCompetitions] = useState<Option[]>([])
  const [categories, setCategories] = useState<Option[]>([])

  useEffect(() => {
    if (competitionId) return
    Promise.all([
      getCompetitions({ status: 'active', limit: 50 }),
      getCompetitions({ status: 'upcoming', limit: 50 }),
      getCategories(true),
    ]).then(([active, upcoming, cats]) => {
      setCompetitions([...active.competitions, ...upcoming.competitions])
      setCategories(cats)
    }).catch(() => toast.error('No se cargaron todas las opciones. Cierra esta ventana y ábrela de nuevo.'))
  }, [competitionId])

  async function create() {
    const opponent = form.opponent.trim()
    if (!opponent) throw new Error('Escribe el nombre del rival.')
    const match = await createMatch({
      competition_id: competition || null,
      category_id: category || null,
      ...formToMatch(form),
    }) as { roster_id: string | null }
    toast.success('Partido creado')
    if (match.roster_id) onCreated({ rosterId: match.roster_id, opponent, competitionId: competition || null })
    else onClose()
  }

  return (
    <DialogForm run={create} failed="No se pudo crear el partido. Inténtalo de nuevo." submit="Crear partido" onCancel={onClose}>
      <MatchFields form={form} onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}>
        {!competitionId && (
          <div className="col-span-2 grid gap-1.5">
            <Label htmlFor="match-competition">{vocab.competition}</Label>
            <select id="match-competition" value={competition} onChange={(e) => setCompetition(e.target.value)} className="field w-full">
              <option value="">Amistoso</option>
              {competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        {categories.length > 0 && (
          <div className="col-span-2 grid gap-1.5">
            <Label htmlFor="match-category">Categoría</Label>
            <select id="match-category" value={category} onChange={(e) => setCategory(e.target.value)} className="field w-full">
              <option value="">Sin categoría</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
      </MatchFields>
    </DialogForm>
  )
}
