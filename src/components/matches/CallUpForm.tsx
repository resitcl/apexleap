'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { availability } from '@/components/rosters/availability'
import { Input } from '@/components/ui/input'
import { bulkAddAthletesToRoster, getAthletesSemaforo } from '@/lib/actions/rosters'
import type { SportVocab } from '@/lib/sport-vocab'
import { DialogForm } from '@/components/ui/form-dialog'

type Person = Awaited<ReturnType<typeof getAthletesSemaforo>>[number]
type Choice = { isStarter: boolean; isCaptain: boolean; number: string }

/** Citar a varias personas de una vez, apenas se crea el partido. */
export function CallUpForm({ rosterId, competitionId, vocab, onClose }: {
  rosterId: string
  competitionId: string | null
  vocab: SportVocab
  onClose: () => void
}) {
  const router = useRouter()
  const [people, setPeople] = useState<Person[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [chosen, setChosen] = useState<Record<string, Choice>>({})
  const [search, setSearch] = useState('')

  useEffect(() => {
    getAthletesSemaforo().then(setPeople).catch(() => setFailed(true))
  }, [])

  const noun = vocab.athletes.toLowerCase()
  const count = Object.keys(chosen).length
  const visible = people?.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())) ?? []

  function toggle(person: Person) {
    setChosen((prev) => {
      const { [person.id]: current, ...rest } = prev
      return current ? rest : { ...prev, [person.id]: { isStarter: true, isCaptain: false, number: String(person.jersey_number ?? '') } }
    })
  }

  const change = (id: string, patch: Partial<Choice>) => setChosen((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))

  async function save() {
    await bulkAddAthletesToRoster({
      rosterId,
      competitionId,
      athletes: Object.entries(chosen).map(([athleteId, c]) => ({
        athleteId,
        isStarter: c.isStarter,
        isCaptain: c.isCaptain,
        number: c.number.trim() ? Number(c.number) : null,
      })),
    })
    toast.success(count === 1 ? '1 persona citada' : `${count} personas citadas`)
    onClose()
    router.refresh()
  }

  return (
    <DialogForm
      run={save}
      failed="No se pudo guardar la lista de citados. Inténtalo de nuevo."
      submit={count ? `Citar a ${count}` : 'Citar'}
      disabled={!count}
      cancel="Citar después"
      onCancel={onClose}
    >
      {failed && <p className="text-danger">No se pudo cargar la lista de {noun}. Puedes citar desde el detalle del partido.</p>}
      {!failed && !people && <p className="text-muted-foreground">Cargando {noun}…</p>}
      {people?.length === 0 && <p className="text-muted-foreground">Todavía no hay {noun} con la ficha activa.</p>}
      {!!people?.length && (
        <>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={`Buscar ${noun}`}
            placeholder="Buscar por nombre"
          />
          {!visible.length && <p className="pt-4 text-muted-foreground">Nadie coincide con «{search}».</p>}
          <ul className="mt-2">
            {visible.map((person) => {
              const choice = chosen[person.id]
              const state = availability(person)
              return (
                <li key={person.id} className="border-row not-first:border-t">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                    <input type="checkbox" checked={!!choice} onChange={() => toggle(person)} className="size-4 shrink-0 accent-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{person.name}</span>
                      <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        <span>{person.category}</span>
                        <span className={state.className}>{state.label}</span>
                      </span>
                    </span>
                  </label>
                  {choice && (
                    <div className="flex items-center gap-3 pb-2.5 pl-7">
                      <select
                        aria-label={`Puesto de ${person.name}`}
                        value={choice.isStarter ? 'starter' : 'reserve'}
                        onChange={(e) => change(person.id, { isStarter: e.target.value === 'starter' })}
                        className="field flex-1"
                      >
                        <option value="starter">Titular</option>
                        <option value="reserve">Suplente</option>
                      </select>
                      <Input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        aria-label={`Número de ${person.name}`}
                        placeholder="N.º"
                        value={choice.number}
                        onChange={(e) => change(person.id, { number: e.target.value })}
                        className="w-18 shrink-0"
                      />
                      <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 md:min-h-9">
                        <input
                          type="checkbox"
                          checked={choice.isCaptain}
                          onChange={(e) => change(person.id, { isCaptain: e.target.checked })}
                          className="size-4 accent-primary"
                        />
                        Capitán
                      </label>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </DialogForm>
  )
}
