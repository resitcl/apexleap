'use client'

import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { chipClass } from '@/components/ui/page-kit'
import { updateAthlete } from '@/lib/actions/athletes'
import { createInjury, resolveInjury } from '@/lib/actions/injuries'
import { HEALTH_LABELS } from '@/lib/athlete-rules'
import { todayYmd } from '@/lib/billing-utils'
import { errorText } from '@/lib/error-text'
import { INJURY_SEVERITIES } from './injuries'

type Health = 'healthy' | 'observation' | 'injured'

/** Estado de salud: se guarda al elegirlo. */
export function HealthStatusPicker({ athleteId, current, disabled }: { athleteId: string; current: string; disabled?: boolean }) {
  const [saving, setSaving] = useState<Health | null>(null)
  const shown = saving ?? current

  async function change(next: Health) {
    if (next === shown) return
    setSaving(next)
    try {
      const { error } = await updateAthlete(athleteId, { health_status: next })
      if (error) toast.error(error)
      else toast.success(`Salud: ${HEALTH_LABELS[next].toLowerCase()}`)
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar. Inténtalo de nuevo.'))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div role="group" aria-label="Estado de salud" className="flex flex-wrap gap-2">
      {(Object.keys(HEALTH_LABELS) as Health[]).map((key) => (
        <button key={key} type="button" aria-pressed={key === shown} disabled={disabled || !!saving} onClick={() => change(key)} className={chipClass(key === shown)}>
          {HEALTH_LABELS[key]}
        </button>
      ))}
    </div>
  )
}

const BODY_PARTS = [
  'Rodilla', 'Tobillo', 'Hombro', 'Espalda', 'Cadera', 'Muslo',
  'Pantorrilla', 'Muñeca', 'Codo', 'Cuello', 'Costillas', 'Otro',
]

export function NewInjuryButton({ athleteId, person, timeZone }: { athleteId: string; person: string; timeZone: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Plus />Registrar lesión</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <InjuryForm athleteId={athleteId} person={person} timeZone={timeZone} onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function InjuryForm({ athleteId, person, timeZone, onClose }: { athleteId: string; person: string; timeZone: string; onClose: () => void }) {
  const [form, setForm] = useState(() => ({
    diagnosis: '', severity: 'medium', body_part: '', start_date: todayYmd(timeZone), estimated_recovery: '', notes: '',
  }))
  const [saving, setSaving] = useState(false)
  const set = (field: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [field]: value }))

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await createInjury({
        athlete_id: athleteId,
        diagnosis: form.diagnosis.trim(),
        severity: form.severity as 'low' | 'medium' | 'high',
        body_part: form.body_part || null,
        start_date: form.start_date,
        estimated_recovery: form.estimated_recovery || null,
        notes: form.notes.trim() || null,
      })
      toast.success('Lesión registrada')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo registrar la lesión. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <DialogHeader className="sm:col-span-2">
        <DialogTitle>Registrar lesión</DialogTitle>
        <DialogDescription>{person} aparecerá como «Lesionado» hasta que le den el alta.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="injury-diagnosis">Diagnóstico</Label>
        <Input id="injury-diagnosis" value={form.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} placeholder="Ej.: esguince de tobillo" minLength={2} required />
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="injury-severity">Gravedad</Label>
        <select id="injury-severity" value={form.severity} onChange={(e) => set('severity', e.target.value)} className="field w-full">
          {Object.entries(INJURY_SEVERITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="injury-body">Zona del cuerpo (opcional)</Label>
        <select id="injury-body" value={form.body_part} onChange={(e) => set('body_part', e.target.value)} className="field w-full">
          <option value="">Sin especificar</option>
          {BODY_PARTS.map((part) => <option key={part}>{part}</option>)}
        </select>
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="injury-start">Desde el</Label>
        <Input id="injury-start" type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} required />
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="injury-recovery">Alta estimada (opcional)</Label>
        <Input id="injury-recovery" type="date" min={form.start_date} value={form.estimated_recovery} onChange={(e) => set('estimated_recovery', e.target.value)} />
      </div>
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="injury-notes">Notas (opcional)</Label>
        <textarea id="injury-notes" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Tratamiento o ejercicios que debe evitar" className="field field-area w-full resize-none" />
      </div>
      <DialogFooter className="sm:col-span-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Registrar lesión'}</Button>
      </DialogFooter>
    </form>
  )
}

export function ResolveInjuryButton({ athleteId, person, injury, last }: {
  athleteId: string
  person: string
  injury: { id: string; diagnosis: string }
  /** Es la única que le queda por sanar. */
  last: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="text-primary hover:text-primary max-md:h-11" onClick={() => setOpen(true)}>Dar de alta</Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`¿Dar de alta a ${person}?`}
        description={`«${injury.diagnosis}» queda como recuperada con fecha de hoy.${last ? ' Su estado de salud pasa a «Apto».' : ' Sigue con otra lesión, así que su estado no cambia.'}`}
        action="Dar de alta"
        run={() => resolveInjury(injury.id, athleteId)}
        done="Lesión marcada como recuperada"
        failed="No se pudo guardar el alta. Inténtalo de nuevo."
      />
    </>
  )
}
