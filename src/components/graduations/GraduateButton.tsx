'use client'

import { useState } from 'react'
import { Award } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CheckList } from '@/components/ui/check-list'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Label } from '@/components/ui/label'
import { graduateAthletes } from '@/lib/actions/graduations'
import { stepName, type Goal } from '@/lib/belt-progression'
import { plural } from '@/lib/format'

export type Candidate = { id: string; name: string; next: Goal; ready: boolean }

/** Graduar a varios el mismo día: cada uno recibe su próximo grado o cinturón. */
export function GraduateButton({ candidates, today }: {
  /** Quienes ya cumplieron sus clases y, después, a quienes les falta poco. */
  candidates: Candidate[]
  today: string
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Award />Graduar</Button>
      <FormDialog
        open={open}
        onClose={close}
        title="Graduar"
        description="Cada uno recibe su próximo grado o cinturón, y sus clases parten de nuevo."
        className="sm:max-w-lg"
      >
        <GraduateForm candidates={candidates} today={today} onClose={close} />
      </FormDialog>
    </>
  )
}

/** «Recibe su tercer grado», «Pasa a cinturón morado». */
const receives = (next: Goal) => (next.stripes > 0 ? `Recibe su ${stepName(next)}` : `Pasa a ${stepName(next)}`)

function GraduateForm({ candidates, today, onClose }: { candidates: Candidate[]; today: string; onClose: () => void }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [date, setDate] = useState(today)
  const ready = candidates.filter((c) => c.ready).length
  const almost = candidates.length - ready
  const chosen = candidates.filter((c) => selected.has(c.id))

  async function save() {
    const { error } = await graduateAthletes(chosen.map(({ id, next }) => ({ id, belt: next.belt, stripes: next.stripes })), date)
    if (error) throw new Error(error)
    toast.success(chosen.length === 1 ? `${chosen[0].name} se graduó` : `Se graduaron ${chosen.length}`)
    onClose()
  }

  return (
    <DialogForm
      run={save}
      onCancel={onClose}
      submit={chosen.length === 0 ? 'Elige al menos a uno' : `Graduar a ${chosen.length}`}
      disabled={chosen.length === 0}
      failed="No se pudieron guardar las graduaciones. Recarga la página y revisa quiénes faltan."
    >
      <div className="mb-5 grid gap-1.5">
        <Label htmlFor="graduation-date">Fecha de la graduación</Label>
        <input id="graduation-date" type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className="field w-full sm:w-44" />
      </div>
      <CheckList
        summary={[
          ready > 0 && plural(ready, 'listo', 'listos'),
          almost > 0 && (almost === 1 ? 'a 1 le falta poco' : `a ${almost} les falta poco`),
        ].filter(Boolean).join(' y ')}
        items={candidates.map(({ id, name, next }) => ({
          id,
          title: name,
          detail: receives(next),
          aside: next.left > 0 && <span className="text-muted-foreground">{next.left === 1 ? 'Falta 1 clase' : `Faltan ${next.left}`}</span>,
        }))}
        selected={selected}
        onChange={setSelected}
      />
    </DialogForm>
  )
}
