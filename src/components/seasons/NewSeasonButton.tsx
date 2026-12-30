'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createSeason } from '@/lib/actions/seasons'
import { SEASON_TYPES, type SeasonType } from './season-types'

export function NewSeasonButton({ year }: { /** El año en curso en el club. */ year: number }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Nueva temporada</Button>
      <FormDialog open={open} onClose={close} title="Nueva temporada">
        <NewSeasonForm year={year} onClose={close} />
      </FormDialog>
    </>
  )
}

/** El nombre y las fechas de costumbre para ese tipo de temporada. */
function suggest(type: SeasonType, year: string) {
  const option = SEASON_TYPES.find((t) => t.value === type)!
  return {
    name: type === 'other' ? '' : `${option.label} ${year}`,
    ...(option.months && { start: `${year}-${option.months[0]}`, end: `${year}-${option.months[1]}` }),
  }
}

function NewSeasonForm({ year, onClose }: { year: number; onClose: () => void }) {
  const router = useRouter()
  const [form, setForm] = useState(() => ({
    type: 'clausura' as SeasonType,
    year: String(year),
    description: '',
    start: '',
    end: '',
    ...suggest('clausura', String(year)),
  }))
  const change = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }))

  async function save() {
    await createSeason({
      name: form.name,
      type: form.type,
      year: Number(form.year),
      start_date: form.start,
      end_date: form.end,
      description: form.description || null,
    })
    toast.success('Temporada creada')
    onClose()
    router.refresh()
  }

  return (
    <DialogForm run={save} failed="No se pudo crear la temporada. Inténtalo de nuevo." submit="Crear temporada" onCancel={onClose}>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="season-type">Tipo</Label>
          <select
            id="season-type"
            value={form.type}
            onChange={(e) => {
              const type = e.target.value as SeasonType
              change({ type, ...suggest(type, form.year) })
            }}
            className="field w-full"
          >
            {SEASON_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="season-year">Año</Label>
          <Input
            id="season-year"
            type="number"
            required
            min={2020}
            max={2035}
            value={form.year}
            onChange={(e) => {
              const next = e.target.value
              // Mientras se escribe el año, las fechas a medias no sirven.
              change(next.length === 4 ? { year: next, ...suggest(form.type, next) } : { year: next })
            }}
          />
        </div>
        <div className="col-span-2 grid gap-1.5">
          <Label htmlFor="season-name">Nombre</Label>
          <Input id="season-name" required minLength={2} value={form.name} onChange={(e) => change({ name: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="season-start">Empieza</Label>
          <Input id="season-start" type="date" required value={form.start} onChange={(e) => change({ start: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="season-end">Termina</Label>
          <Input id="season-end" type="date" required value={form.end} onChange={(e) => change({ end: e.target.value })} />
        </div>
        <div className="col-span-2 grid gap-1.5">
          <Label htmlFor="season-description">Descripción (opcional)</Label>
          <Input id="season-description" value={form.description} onChange={(e) => change({ description: e.target.value })} />
        </div>
      </div>
    </DialogForm>
  )
}
