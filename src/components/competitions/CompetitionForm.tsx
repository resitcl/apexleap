'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategories } from '@/lib/actions/categories'
import { createCompetition, updateCompetition } from '@/lib/actions/competitions'
import { competitionWords, type SportVocab } from '@/lib/sport-vocab'
import { COMPETITION_STATUSES, COMPETITION_TYPES, type CompetitionStatus, type CompetitionType } from './labels'

type SeasonOption = { id: string; name: string; is_active: boolean }

export type EditableCompetition = {
  id: string
  name: string
  type: string
  status: string
  sport: string | null
  location: string | null
  start_date: string
  end_date: string | null
  description: string | null
  notes: string | null
  category_id?: string | null
}

export function NewCompetitionButton({ seasons, activeSeasonId, vocab }: { seasons: SeasonOption[]; activeSeasonId: string | null; vocab: SportVocab }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const words = competitionWords(vocab)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />{words.new}</Button>
      <FormDialog open={open} onClose={close} title={words.new}>
        <CompetitionForm seasons={seasons} activeSeasonId={activeSeasonId} vocab={vocab} onClose={close} />
      </FormDialog>
    </>
  )
}

export function EditCompetitionDialog({ competition, vocab, open, onClose }: { competition: EditableCompetition; vocab: SportVocab; open: boolean; onClose: () => void }) {
  return (
    <FormDialog open={open} onClose={onClose} title={`Editar ${competitionWords(vocab).one}`}>
      <CompetitionForm competition={competition} vocab={vocab} onClose={onClose} />
    </FormDialog>
  )
}

/** Crear pide la temporada; editar, el estado y las notas. Lo demás es igual. */
function CompetitionForm({ competition, seasons = [], activeSeasonId, vocab, onClose }: {
  competition?: EditableCompetition
  seasons?: SeasonOption[]
  activeSeasonId?: string | null
  vocab: SportVocab
  onClose: () => void
}) {
  const router = useRouter()
  const words = competitionWords(vocab)
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([])
  const [form, setForm] = useState({
    name: competition?.name ?? '',
    type: competition?.type ?? 'tournament',
    status: competition?.status ?? 'upcoming',
    sport: competition?.sport ?? '',
    location: competition?.location ?? '',
    start: competition?.start_date ?? '',
    end: competition?.end_date ?? '',
    description: competition?.description ?? '',
    notes: competition?.notes ?? '',
    category: competition?.category_id ?? '',
    season: activeSeasonId ?? '',
  })
  const change = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }))

  useEffect(() => {
    getCategories(true).then(setCategories).catch(() => toast.error('No se cargaron las categorías. Cierra esta ventana y ábrela de nuevo para elegir una.'))
  }, [])

  async function save() {
    const data = {
      name: form.name.trim(),
      type: form.type as CompetitionType,
      status: form.status as CompetitionStatus,
      sport: form.sport || null,
      location: form.location || null,
      start_date: form.start,
      end_date: form.end || null,
      description: form.description || null,
      notes: form.notes || null,
      category_id: form.category || null,
    }
    if (data.name.length < 2) throw new Error('Escribe un nombre de al menos dos letras.')
    if (competition) await updateCompetition(competition.id, data)
    else await createCompetition({ ...data, season_id: form.season || null })
    toast.success(`${vocab.competition} ${competition ? 'actualizad' : 'cread'}${words.o}`)
    onClose()
    router.refresh()
  }

  return (
    <DialogForm
      run={save}
      failed={`No se pudo guardar ${words.the}. Inténtalo de nuevo.`}
      submit={competition ? 'Guardar' : `Crear ${words.one}`}
      onCancel={onClose}
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 grid gap-1.5">
          <Label htmlFor="competition-name">Nombre</Label>
          <Input id="competition-name" required value={form.name} onChange={(e) => change({ name: e.target.value })} placeholder="Copa Regional" />
        </div>

        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="competition-type">Tipo</Label>
          <select id="competition-type" value={form.type} onChange={(e) => change({ type: e.target.value })} className="field w-full">
            {COMPETITION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {competition ? (
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="competition-status">Estado</Label>
            <select id="competition-status" value={form.status} onChange={(e) => change({ status: e.target.value })} className="field w-full">
              {COMPETITION_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
        ) : seasons.length > 0 && (
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="competition-season">Temporada</Label>
            <select id="competition-season" value={form.season} onChange={(e) => change({ season: e.target.value })} className="field w-full">
              <option value="">Sin temporada</option>
              {seasons.map((s) => <option key={s.id} value={s.id}>{s.is_active ? `${s.name} (activa)` : s.name}</option>)}
            </select>
          </div>
        )}

        <div className="col-start-1 grid min-w-0 gap-1.5">
          <Label htmlFor="competition-start">Empieza</Label>
          <Input id="competition-start" type="date" required value={form.start} onChange={(e) => change({ start: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="competition-end">Termina (opcional)</Label>
          <Input id="competition-end" type="date" value={form.end} onChange={(e) => change({ end: e.target.value })} />
        </div>

        {categories.length > 0 && (
          <div className="col-span-2 grid gap-1.5">
            <Label htmlFor="competition-category">Categoría</Label>
            <select id="competition-category" value={form.category} onChange={(e) => change({ category: e.target.value })} className="field w-full">
              <option value="">Todas las categorías</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}

        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="competition-place">Lugar (opcional)</Label>
          <Input id="competition-place" value={form.location} onChange={(e) => change({ location: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="competition-sport">Deporte (opcional)</Label>
          <Input id="competition-sport" value={form.sport} onChange={(e) => change({ sport: e.target.value })} />
        </div>

        <div className="col-span-2 grid gap-1.5">
          <Label htmlFor="competition-description">Descripción (opcional)</Label>
          <textarea id="competition-description" rows={2} value={form.description} onChange={(e) => change({ description: e.target.value })} className="field field-area w-full" />
        </div>
        {competition && (
          <div className="col-span-2 grid gap-1.5">
            <Label htmlFor="competition-notes">Notas internas (opcional)</Label>
            <textarea id="competition-notes" rows={2} value={form.notes} onChange={(e) => change({ notes: e.target.value })} className="field field-area w-full" />
          </div>
        )}
      </div>
    </DialogForm>
  )
}
