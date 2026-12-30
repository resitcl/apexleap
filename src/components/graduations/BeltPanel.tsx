'use client'

import { useState } from 'react'
import { Pencil, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Belt } from '@/components/athlete/belt-visual'
import { Options } from '@/components/athlete/SportFieldInput'
import { BeltGoals } from '@/components/graduations/BeltGoals'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Label } from '@/components/ui/label'
import { DataList, Panel } from '@/components/ui/page-kit'
import { RowMenu } from '@/components/ui/row-menu'
import { correctAthleteRank, graduateAthletes, undoLastGraduation } from '@/lib/actions/graduations'
import {
  BJJ_BELTS, isHigher, MAX_STRIPES, rankName, rankStamp, type BeltProgress, type Graduation, type Rank,
} from '@/lib/belt-progression'
import { formatDay } from '@/lib/format'

type Props = {
  athleteId: string
  person: string
  /** `null` si falta registrar su cinturón. */
  rank: Rank | null
  progress: BeltProgress | null
  /** De la más antigua a la más nueva. */
  graduations: Graduation[]
  today: string
}

const HISTORY = 5
const longDate = (ymd: string) => formatDay(ymd, { day: 'numeric', month: 'short', year: 'numeric' })

/** El cinturón de una persona en su ficha: cuánto le falta, graduarla y corregirla. */
export function BeltPanel({ readOnly, ...props }: Props & { readOnly?: boolean }) {
  const [dialog, setDialog] = useState<'graduate' | 'correct' | 'undo' | null>(null)
  const { athleteId, person, rank, progress, graduations } = props
  const close = () => setDialog(null)
  const last = graduations.at(-1)
  const highest = rank && !BJJ_BELTS.some((b) => isHigher({ belt: b.value, stripes: MAX_STRIPES }, rank))

  return (
    <Panel
      title={rank ? `Cinturón ${rankName(rank).toLowerCase()}` : 'Cinturón'}
      aside={!readOnly && rank && (
        <span className="-mr-1.5 flex items-center gap-1">
          {!highest && <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => setDialog('graduate')}>Graduar</Button>}
          <RowMenu
            label={`Más acciones para el cinturón de ${person}`}
            items={[
              { label: 'Corregir cinturón', icon: Pencil, onSelect: () => setDialog('correct') },
              last?.from && { label: 'Deshacer la última', icon: Undo2, onSelect: () => setDialog('undo') },
            ]}
          />
        </span>
      )}
    >
      {rank ? (
        <div className="flex flex-col gap-4">
          <Belt belt={rank.belt} stripes={rank.stripes} label={`Cinturón ${rankName(rank).toLowerCase()}`} />
          {progress
            ? <BeltGoals progress={progress} />
            : <p className="text-muted-foreground">Los grados del cinturón negro se entregan por años, no por clases.</p>}
          <History graduations={graduations} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="flex-1 basis-40 text-muted-foreground">Falta registrar cuál tiene.</p>
          {!readOnly && <Button type="button" variant="outline" onClick={() => setDialog('correct')}>Registrar cinturón</Button>}
        </div>
      )}

      {rank && (
        <FormDialog open={dialog === 'graduate'} onClose={close} title={`Graduar a ${person}`} description="Sus clases parten de nuevo desde el día siguiente.">
          <GraduateForm {...props} rank={rank} onClose={close} />
        </FormDialog>
      )}
      <FormDialog
        open={dialog === 'correct'}
        onClose={close}
        title={rank ? 'Corregir cinturón' : 'Registrar cinturón'}
        description={rank ? `Cambia lo que tiene ${person}, sin contarlo como una graduación.` : `El que tiene ${person} hoy.`}
      >
        <CorrectForm {...props} onClose={close} />
      </FormDialog>
      <ConfirmDialog
        open={dialog === 'undo'}
        onClose={close}
        title="¿Deshacer la última graduación?"
        description={last?.from && `${person} vuelve a tener ${rankName(last.from).toLowerCase()}, y sus clases se cuentan como antes.`}
        action="Deshacer"
        run={async () => {
          const { error } = await undoLastGraduation(athleteId, rankStamp(rank, graduations))
          if (!error) return
          // Lo que se iba a deshacer ya no es lo último: se cierra para que se vea cómo quedó.
          close()
          throw new Error(error)
        }}
        done="Graduación deshecha"
        failed="No se pudo deshacer. Inténtalo de nuevo."
      />
    </Panel>
  )
}

/** Lo que ha recibido, de lo más nuevo a lo más antiguo. */
function History({ graduations }: { graduations: Graduation[] }) {
  const received = graduations.filter((g) => g.date).reverse()
  if (received.length === 0) return null
  return (
    <DataList
      className="border-t border-row pt-4"
      items={received.slice(0, HISTORY).map((g) => ({ label: rankName(g), value: longDate(g.date!) }))}
    />
  )
}

/** El cinturón y sus grados. `after` deja solo los que vienen después. */
function RankFields({ value, onChange, after }: { value: Rank | null; onChange: (rank: Rank) => void; after?: Rank }) {
  const belts = BJJ_BELTS.filter((b) => !after || isHigher({ belt: b.value, stripes: MAX_STRIPES }, after))
  const stripesOf = (belt: string) =>
    Array.from({ length: MAX_STRIPES + 1 }, (_, stripes) => stripes).filter((stripes) => !after || isHigher({ belt, stripes }, after))
  const belt = value?.belt ?? ''
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="grid content-start gap-1.5">
        <Label htmlFor="rank-belt">Cinturón</Label>
        <select id="rank-belt" required value={belt} onChange={(e) => onChange({ belt: e.target.value, stripes: stripesOf(e.target.value)[0] })} className="field w-full">
          {!belt && <option value="">Elige uno</option>}
          <Options options={belts} />
        </select>
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="rank-stripes">Grados</Label>
        <select id="rank-stripes" value={value?.stripes ?? 0} disabled={!belt} onChange={(e) => onChange({ belt, stripes: Number(e.target.value) })} className="field w-full">
          {stripesOf(belt).map((n) => <option key={n} value={n}>{n === 0 ? 'Sin grados' : n === 1 ? '1 grado' : `${n} grados`}</option>)}
        </select>
      </div>
    </div>
  )
}

function DateField({ label, help, ...input }: { label: string; help?: string; value: string; onChange: (value: string) => void; max: string; min?: string; required?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="rank-date">{label}</Label>
      <input {...input} id="rank-date" type="date" onChange={(e) => input.onChange(e.target.value)} className="field w-full" />
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  )
}

function GraduateForm({ athleteId, person, rank, progress, graduations, today, onClose }: Props & { rank: Rank; onClose: () => void }) {
  const [next, setNext] = useState<Rank>(() => progress?.next ?? { ...rank, stripes: rank.stripes + 1 })
  const [date, setDate] = useState(today)

  async function save() {
    const { error } = await graduateAthletes([{ id: athleteId, belt: next.belt, stripes: next.stripes }], date)
    if (error) throw new Error(error)
    toast.success(`${person} ahora tiene ${rankName(next).toLowerCase()}`)
    onClose()
  }

  return (
    <DialogForm run={save} onCancel={onClose} submit="Graduar" failed="No se pudo guardar la graduación. Inténtalo de nuevo.">
      <div className="grid gap-4">
        <RankFields value={next} onChange={setNext} after={rank} />
        <DateField label="Fecha" required value={date} onChange={setDate} min={graduations.at(-1)?.date ?? undefined} max={today} />
      </div>
    </DialogForm>
  )
}

function CorrectForm({ athleteId, rank, graduations, today, onClose }: Props & { onClose: () => void }) {
  const last = graduations.at(-1)
  // De cuando se abrió: aunque la pantalla se actualice detrás, lo que se corrige es lo que se estaba viendo.
  const [seen] = useState(() => rankStamp(rank, graduations))
  const [value, setValue] = useState(rank)
  const [date, setDate] = useState(last?.date ?? '')
  const [extra, setExtra] = useState(last?.extra ? String(last.extra) : '')

  async function save() {
    if (!value) return
    const { error } = await correctAthleteRank(athleteId, seen, value, date || null, Number(extra) || 0)
    if (error) throw new Error(error)
    toast.success(`Cinturón guardado: ${rankName(value).toLowerCase()}`)
    onClose()
  }

  return (
    <DialogForm run={save} onCancel={onClose} submit="Guardar" disabled={!value} failed="No se pudo guardar el cinturón. Inténtalo de nuevo.">
      <div className="grid gap-4">
        <RankFields value={value} onChange={setValue} />
        <DateField
          label="Última graduación (opcional)"
          help="Sus clases se cuentan desde el día siguiente."
          value={date}
          onChange={setDate}
          max={today}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="rank-extra">Clases sin registrar (opcional)</Label>
          <input id="rank-extra" type="number" inputMode="numeric" min={0} max={9999} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="0" className="field w-full tabular-nums" />
          <p className="text-xs text-muted-foreground">Las que hizo desde entonces y no están en la app.</p>
        </div>
      </div>
    </DialogForm>
  )
}
