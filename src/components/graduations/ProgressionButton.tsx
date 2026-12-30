'use client'

import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { Belt } from '@/components/athlete/belt-visual'
import { Button } from '@/components/ui/button'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Label } from '@/components/ui/label'
import { saveBeltProgression } from '@/lib/actions/graduations'
import {
  classesPerBelt, isStepClasses, MAX_STEP_CLASSES, PROGRESSION_GROUPS, timeFor, type BeltProgression, type StepClasses,
} from '@/lib/belt-progression'

/** Con cuántas clases por semana se calcula el tiempo que toma cada cinturón. */
const PER_WEEK = 3

/** Cuántas clases pide cada grado y cada cinturón. */
export function ProgressionButton({ settings, isSet, today, label = 'Configurar clases' }: {
  settings: BeltProgression
  /** Ya se guardó alguna vez: antes de eso los alumnos no ven su avance. */
  isSet: boolean
  today: string
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}><SlidersHorizontal />{label}</Button>
      <FormDialog
        open={open}
        onClose={close}
        title="Clases por grado y cinturón"
        description="Cuántas pide cada grado, y cuántas van del cuarto grado al cinturón siguiente."
        className="sm:max-w-lg"
      >
        <ProgressionForm settings={settings} isSet={isSet} today={today} onClose={close} />
      </FormDialog>
    </>
  )
}

type Fields = { stripe: string; belt: string }

const toSteps = ({ stripe, belt }: Fields): StepClasses => ({ stripe: Number(stripe), belt: Number(belt) })

function ProgressionForm({ settings, isSet, today, onClose }: { settings: BeltProgression; isSet: boolean; today: string; onClose: () => void }) {
  const [steps, setSteps] = useState(() => Object.fromEntries(PROGRESSION_GROUPS.map(({ key }) =>
    [key, { stripe: String(settings[key].stripe), belt: String(settings[key].belt) }])) as Record<string, Fields>)
  const [solidKidsBelts, setSolidKidsBelts] = useState(settings.solidKidsBelts)
  const [countFrom, setCountFrom] = useState(settings.countFrom ?? '')

  async function save() {
    const { error } = await saveBeltProgression({
      ...(Object.fromEntries(PROGRESSION_GROUPS.map(({ key }) => [key, toSteps(steps[key])])) as Record<string, StepClasses>),
      solidKidsBelts,
      countFrom: countFrom || null,
    } as BeltProgression)
    if (error) throw new Error(error)
    toast.success(isSet ? 'Clases guardadas' : 'Listo: tus alumnos ya ven su progreso')
    onClose()
  }

  return (
    <DialogForm run={save} onCancel={onClose} submit="Guardar" failed="No se pudieron guardar las clases. Inténtalo de nuevo.">
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-x-3 gap-y-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem]">
        <span aria-hidden className="col-start-2 text-xs font-medium text-subtle-foreground">Cada grado</span>
        <span aria-hidden className="text-xs font-medium text-subtle-foreground">Al cinturón</span>
        {PROGRESSION_GROUPS.map(({ key, label, ...group }) => {
          const total = toSteps(steps[key])
          const isValid = isStepClasses(total.stripe) && isStepClasses(total.belt)
          const input = (field: keyof Fields, name: string) => (
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_STEP_CLASSES}
              required
              aria-label={`${label}, ${name}`}
              value={steps[key][field]}
              onChange={(e) => setSteps((prev) => ({ ...prev, [key]: { ...prev[key], [field]: e.target.value } }))}
              className="field w-full tabular-nums"
            />
          )
          return (
            <div key={key} className="contents">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <Belt belt={key === 'kids' ? 'gray' : key} stripes={0} small />
                  {label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {'detail' in group && <span className="block">{group.detail}</span>}
                  {isValid && `${classesPerBelt(total)} en total, ${timeFor(classesPerBelt(total), PER_WEEK)}`}
                </p>
              </div>
              {input('stripe', 'clases por cada grado')}
              {input('belt', 'clases del cuarto grado al cinturón siguiente')}
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-subtle-foreground">El tiempo es para quien viene {PER_WEEK} veces por semana.</p>

      <label className="mt-5 flex cursor-pointer gap-3 border-t pt-5">
        <input type="checkbox" checked={solidKidsBelts} onChange={(e) => setSolidKidsBelts(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-primary" />
        <span>
          <span className="block font-medium">Los niños usan solo cinturones de un color</span>
          <span className="block text-muted-foreground">Sin los que llevan una franja blanca o negra.</span>
        </span>
      </label>

      <div className="mt-5 grid gap-1.5">
        <Label htmlFor="count-from">Contar asistencias desde (opcional)</Label>
        <input id="count-from" type="date" max={today} value={countFrom} onChange={(e) => setCountFrom(e.target.value)} className="field w-full sm:w-44" />
        <p className="text-xs text-muted-foreground">
          Para quienes no tienen la fecha de su última graduación. Si lo dejas vacío, cuentan todas sus clases.
        </p>
      </div>
    </DialogForm>
  )
}
