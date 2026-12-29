'use client'

import { useId, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MATCH_STATUSES, clock, type MatchInfo } from './match-info'

/** Los datos de un partido mientras se escriben. El marcador se guarda por local y visita; aquí es nuestro y del rival. */
export type MatchForm = {
  opponent: string
  match_date: string
  match_time: string
  location: string
  is_home: boolean
  ours: string
  theirs: string
  status: string
  notes: string
}

export const emptyMatch = (today: string): MatchForm => ({
  opponent: '', match_date: today, match_time: '', location: '', is_home: true, ours: '', theirs: '', status: 'scheduled', notes: '',
})

export function matchToForm(match: MatchInfo & { opponent: string | null; notes: string | null }): MatchForm {
  const [ours, theirs] = match.is_home ? [match.home_score, match.away_score] : [match.away_score, match.home_score]
  return {
    opponent: match.opponent ?? '',
    match_date: match.match_date,
    match_time: clock(match.match_time),
    location: match.location ?? '',
    is_home: match.is_home,
    ours: ours == null ? '' : String(ours),
    theirs: theirs == null ? '' : String(theirs),
    status: match.status,
    notes: match.notes ?? '',
  }
}

/** Lo que reciben las acciones de crear y editar. Un partido programado no lleva marcador. */
export function formToMatch(form: MatchForm) {
  const score = (value: string) => (form.status !== 'scheduled' && value !== '' ? Number(value) : null)
  return {
    opponent: form.opponent.trim(),
    match_date: form.match_date,
    match_time: form.match_time || null,
    location: form.location || undefined,
    is_home: form.is_home,
    home_score: score(form.is_home ? form.ours : form.theirs),
    away_score: score(form.is_home ? form.theirs : form.ours),
    status: form.status,
    notes: form.notes || undefined,
  }
}

/** Campos comunes de crear y editar un partido. `children` va después del rival. */
export function MatchFields({ form, onChange, children }: {
  form: MatchForm
  onChange: (patch: Partial<MatchForm>) => void
  children?: ReactNode
}) {
  const id = useId()
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="col-span-2 grid gap-1.5">
        <Label htmlFor={`${id}-opponent`}>Rival</Label>
        <Input id={`${id}-opponent`} required value={form.opponent} onChange={(e) => onChange({ opponent: e.target.value })} placeholder="Nombre del equipo" />
      </div>

      {children}

      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-date`}>Fecha</Label>
        <Input id={`${id}-date`} type="date" required value={form.match_date} onChange={(e) => onChange({ match_date: e.target.value })} />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-time`}>Hora (opcional)</Label>
        <Input id={`${id}-time`} type="time" value={form.match_time} onChange={(e) => onChange({ match_time: e.target.value })} />
      </div>

      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-place`}>Lugar (opcional)</Label>
        <Input id={`${id}-place`} value={form.location} onChange={(e) => onChange({ location: e.target.value })} placeholder="Cancha o estadio" />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-side`}>Jugamos de</Label>
        <select id={`${id}-side`} value={form.is_home ? 'home' : 'away'} onChange={(e) => onChange({ is_home: e.target.value === 'home' })} className="field w-full">
          <option value="home">Local</option>
          <option value="away">Visita</option>
        </select>
      </div>

      <div className="col-span-2 grid gap-1.5">
        <Label htmlFor={`${id}-status`}>Estado</Label>
        <select id={`${id}-status`} value={form.status} onChange={(e) => onChange({ status: e.target.value })} className="field w-full">
          {MATCH_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      {form.status !== 'scheduled' && <ScoreFields ours={form.ours} theirs={form.theirs} onChange={onChange} />}

      <div className="col-span-2 grid gap-1.5">
        <Label htmlFor={`${id}-notes`}>Notas (opcional)</Label>
        <textarea id={`${id}-notes`} rows={2} value={form.notes} onChange={(e) => onChange({ notes: e.target.value })} className="field field-area w-full" />
      </div>
    </div>
  )
}

/** El marcador, siempre con el nuestro primero. Va dentro de una grilla de dos columnas. */
export function ScoreFields({ ours, theirs, onChange }: {
  ours: string
  theirs: string
  onChange: (patch: { ours?: string; theirs?: string }) => void
}) {
  const id = useId()
  return (
    <>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-ours`}>Nuestro marcador</Label>
        <Input id={`${id}-ours`} type="number" inputMode="numeric" min={0} value={ours} onChange={(e) => onChange({ ours: e.target.value })} />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={`${id}-theirs`}>Marcador del rival</Label>
        <Input id={`${id}-theirs`} type="number" inputMode="numeric" min={0} value={theirs} onChange={(e) => onChange({ theirs: e.target.value })} />
      </div>
    </>
  )
}
