'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownUp, UserMinus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { DialogBody, FormDialog } from '@/components/ui/form-dialog'
import { errorText } from '@/lib/error-text'
import { RowMenu } from '@/components/ui/row-menu'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { addAthleteToRoster, getAthletesSemaforo, removeAthleteFromRoster, updateRosterAthleteStarter } from '@/lib/actions/rosters'
import { isRosterTitular, partitionRosterByStarter } from '@/lib/roster-partition'
import type { SportVocab } from '@/lib/sport-vocab'
import { availability } from './availability'
import type { RosterPerson } from './RosterPeople'

type Props = {
  rosterId: string
  rosterName: string
  competitionId: string | null
  people: RosterPerson[]
  vocab: SportVocab
}

/** Citar, quitar y pasar entre titulares y suplentes. */
export function CallUpButton(props: Props) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} className="max-md:h-11">
        <UserPlus />{props.people.length ? 'Editar citados' : `Citar ${props.vocab.athletes.toLowerCase()}`}
      </Button>
      <FormDialog open={open} onClose={close} title="Citados" description={props.rosterName}>
        <DialogBody className="space-y-5">
          <AddPerson {...props} />
          <CurrentPeople {...props} />
        </DialogBody>
        <DialogFooter className="border-t px-5 py-4">
          <Button type="button" variant="outline" onClick={close}>Listo</Button>
        </DialogFooter>
      </FormDialog>
    </>
  )
}

const EMPTY = { athleteId: '', number: '', position: '', isCaptain: false, isStarter: true }

function AddPerson({ rosterId, competitionId, people, vocab }: Props) {
  const router = useRouter()
  const [all, setAll] = useState<Awaited<ReturnType<typeof getAthletesSemaforo>>>([])
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

  const noun = vocab.athletes.toLowerCase()
  useEffect(() => {
    getAthletesSemaforo().then(setAll).catch(() => toast.error(`No se pudo cargar la lista de ${noun}. Cierra esta ventana y ábrela de nuevo.`))
  }, [noun])

  const called = new Set(people.map((p) => p.athletes?.id))
  const available = all.filter((a) => !called.has(a.id))
  const numberOwner = form.number && people.find((p) => p.number === Number(form.number))

  async function add(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await addAthleteToRoster({
        rosterId,
        competitionId,
        athleteId: form.athleteId,
        number: form.number ? Number(form.number) : null,
        position: form.position || null,
        isCaptain: form.isCaptain,
        isStarter: form.isStarter,
      })
      toast.success(`Se citó a ${all.find((a) => a.id === form.athleteId)?.name}`)
      setForm(EMPTY)
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo citar. Inténtalo de nuevo.'))
    }
    setBusy(false)
  }

  return (
    <form onSubmit={add} className="grid grid-cols-2 gap-4">
      <div className="col-span-2 grid gap-1.5">
        <Label htmlFor="call-up-person">{vocab.athlete}</Label>
        <select
          id="call-up-person"
          required
          value={form.athleteId}
          onChange={(e) => {
            const person = all.find((a) => a.id === e.target.value)
            setForm((prev) => ({ ...prev, athleteId: e.target.value, number: String(person?.jersey_number ?? '') }))
          }}
          className="field w-full"
        >
          <option value="">Elige a quién citar</option>
          {available.map((a) => (
            <option key={a.id} value={a.id}>{a.semaforo === 'green' ? a.name : `${a.name} (${availability(a).label})`}</option>
          ))}
        </select>
      </div>
      <div className="grid min-w-0 content-start gap-1.5">
        <Label htmlFor="call-up-number">Número (opcional)</Label>
        <Input
          id="call-up-number"
          type="number"
          min={1}
          max={999}
          inputMode="numeric"
          value={form.number}
          onChange={(e) => setForm((prev) => ({ ...prev, number: e.target.value }))}
          aria-invalid={!!numberOwner}
          aria-describedby={numberOwner ? 'call-up-number-taken' : undefined}
        />
        {numberOwner && (
          <p id="call-up-number-taken" className="text-xs text-danger">Ya lo usa {numberOwner.athletes?.name ?? 'otra persona'}.</p>
        )}
      </div>
      <div className="grid min-w-0 content-start gap-1.5">
        <Label htmlFor="call-up-position">Posición (opcional)</Label>
        <Input id="call-up-position" value={form.position} onChange={(e) => setForm((prev) => ({ ...prev, position: e.target.value }))} />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="call-up-role">Entra como</Label>
        <select
          id="call-up-role"
          value={form.isStarter ? 'starter' : 'reserve'}
          onChange={(e) => setForm((prev) => ({ ...prev, isStarter: e.target.value === 'starter' }))}
          className="field w-full"
        >
          <option value="starter">Titular</option>
          <option value="reserve">Suplente</option>
        </select>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end md:min-h-9">
        <input
          type="checkbox"
          checked={form.isCaptain}
          onChange={(e) => setForm((prev) => ({ ...prev, isCaptain: e.target.checked }))}
          className="size-4 accent-primary"
        />
        Capitán
      </label>
      <Button type="submit" disabled={busy} className="col-span-2 justify-self-start">{busy ? 'Citando…' : 'Citar'}</Button>
    </form>
  )
}

function CurrentPeople({ rosterId, competitionId, people }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const { titulares, suplentes } = partitionRosterByStarter(people)

  async function run(person: RosterPerson, action: () => Promise<unknown>, done: string) {
    setBusy(person.id)
    try {
      await action()
      toast.success(done)
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar el cambio. Inténtalo de nuevo.'))
    }
    setBusy(null)
  }

  return [{ title: 'Titulares', group: titulares }, { title: 'Suplentes', group: suplentes }].map(({ title, group }) => group.length > 0 && (
    <section key={title}>
      <h3 className="mb-1 text-xs font-medium text-muted-foreground">{title} ({group.length})</h3>
      <ul>
        {group.map((p) => {
          const name = p.athletes?.name ?? 'Ficha eliminada'
          const starter = isRosterTitular(p.is_starter)
          const details = [p.number != null && `N.º ${p.number}`, p.position, p.is_captain && 'Capitán'].filter(Boolean).join(', ')
          return (
            <li key={p.id} className="flex min-h-11 items-center gap-3 border-row py-1 not-first:border-t">
              <div className="min-w-0 flex-1">
                <p className="truncate">{name}</p>
                {details && <p className="truncate text-xs text-muted-foreground">{details}</p>}
              </div>
              <RowMenu
                label={`Acciones de ${name}`}
                items={[
                  {
                    label: starter ? 'Pasar a suplentes' : 'Pasar a titulares',
                    icon: ArrowDownUp,
                    disabled: busy === p.id,
                    onSelect: () => run(
                      p,
                      () => updateRosterAthleteStarter({ rosterAthleteId: p.id, rosterId, competitionId, isStarter: !starter }),
                      `${name} pasó a ${starter ? 'suplentes' : 'titulares'}`,
                    ),
                  },
                  {
                    label: 'Quitar de la lista',
                    icon: UserMinus,
                    destructive: true,
                    disabled: busy === p.id,
                    onSelect: () => run(
                      p,
                      () => removeAthleteFromRoster({ rosterAthleteId: p.id, competitionId, rosterId }),
                      `Se quitó a ${name} de la lista`,
                    ),
                  },
                ]}
              />
            </li>
          )
        })}
      </ul>
    </section>
  ))
}
