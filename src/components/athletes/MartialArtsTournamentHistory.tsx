'use client'

import { useId, useState, type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isBjj } from '@/lib/belt-progression'
import {
  BJJ_AGE_DIVISION_OPTIONS,
  BJJ_BELT_AT_EVENT_OPTIONS,
  BJJ_FORMAT_OPTIONS,
  BJJ_RESULT_WEIGHT_OPTIONS,
  createEmptyPlacing,
  getGenericCategoryOptions,
  MEDAL_OPTIONS,
  type CompetitorDefaults,
  type TournamentPlacing,
} from '@/lib/martial-arts-tournament-results'
import {
  getMartialArtsFederationOptions,
  MARTIAL_ARTS_FEDERATION_OTHER,
  type TournamentHistoryEntry,
} from '@/lib/sport-fields'

export function newTournament(): TournamentHistoryEntry {
  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `th-${Date.now()}`,
    federation: '',
    event_name: '',
    date: undefined,
    results: [],
    notes: undefined,
  }
}

function SelectField<T extends string>({ label, value, options, onChange, className }: {
  label: string
  /** Vacío pide elegir antes de guardar. */
  value: T | ''
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5">{label}</Label>
      <select id={id} required value={value} onChange={(e) => onChange(e.target.value as T)} className="field w-full">
        {!value && <option value="" disabled>Elige una opción</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

function FederationField({ value, options, onChange }: {
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}) {
  const id = useId()
  const isPreset = options.some((o) => o.value === value && o.value !== MARTIAL_ARTS_FEDERATION_OTHER)
  // Lo que se escribe en «Otra» se guarda tal cual. Mientras está vacío, solo aquí se sabe que la eligió.
  const [pickedOther, setPickedOther] = useState(false)
  const selected = isPreset ? value : value || pickedOther ? MARTIAL_ARTS_FEDERATION_OTHER : ''

  return (
    <div className="space-y-2 sm:col-span-2">
      <div>
        <Label htmlFor={id} className="mb-1.5">Federación o circuito (opcional)</Label>
        <select
          id={id}
          value={selected}
          onChange={(e) => {
            const other = e.target.value === MARTIAL_ARTS_FEDERATION_OTHER
            setPickedOther(other)
            onChange(other ? '' : e.target.value)
          }}
          className="field w-full"
        >
          <option value="">Sin indicar</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {selected === MARTIAL_ARTS_FEDERATION_OTHER && (
        <Input
          value={value}
          onChange={(e) => {
            setPickedOther(true)
            onChange(e.target.value)
          }}
          aria-label="Nombre de la federación o circuito"
          placeholder="Ej.: federación local, open regional…"
        />
      )}
    </div>
  )
}

/** Los campos de un resultado, con el botón para quitarlo. */
function ResultFields({ onRemove, children }: { onRemove: () => void; children: ReactNode }) {
  return (
    <li className="rounded-lg bg-muted/60 p-3">
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="mt-2 -ml-2 text-muted-foreground">
        <Trash2 /> Quitar resultado
      </Button>
    </li>
  )
}

function BjjResultFields({ placing, onChange }: { placing: TournamentPlacing; onChange: (p: TournamentPlacing) => void }) {
  const format = placing.divisionFormat ?? 'gi'

  return (
    <>
      <SelectField label="Resultado" value={placing.medal} options={MEDAL_OPTIONS} onChange={(medal) => onChange({ ...placing, medal })} />
      <SelectField label="Modalidad" value={format} options={BJJ_FORMAT_OPTIONS} onChange={(divisionFormat) => onChange({ ...placing, divisionFormat })} />
      {(format === 'gi' || format === 'nogi') && (
        <SelectField
          label="Categoría de peso"
          value={placing.weightClass ?? ''}
          options={BJJ_RESULT_WEIGHT_OPTIONS}
          onChange={(weightClass) => onChange({ ...placing, weightClass })}
          className="sm:col-span-2"
        />
      )}
      <SelectField
        label="División de edad"
        value={placing.ageDivision ?? ''}
        options={BJJ_AGE_DIVISION_OPTIONS}
        onChange={(ageDivision) => onChange({ ...placing, ageDivision })}
      />
      <SelectField
        label="Cinturón con que compitió"
        value={placing.belt ?? ''}
        options={BJJ_BELT_AT_EVENT_OPTIONS}
        onChange={(belt) => onChange({ ...placing, belt })}
      />
    </>
  )
}

function GenericResultFields({ sportType, placing, onChange }: {
  sportType: string
  placing: TournamentPlacing
  onChange: (p: TournamentPlacing) => void
}) {
  const categories = getGenericCategoryOptions(sportType)
  return (
    <>
      <SelectField label="Resultado" value={placing.medal} options={MEDAL_OPTIONS} onChange={(medal) => onChange({ ...placing, medal })} />
      <SelectField
        label="Categoría o modalidad"
        value={placing.categoryKey ?? ''}
        options={categories}
        onChange={(categoryKey) => onChange({ ...placing, categoryKey })}
      />
    </>
  )
}

/** Los campos de un campeonato. De los que vienen de Smoothcomp ya se sabe cuál es: solo se piden los resultados. */
export function TournamentFields({ sportType, entry, defaults, onChange }: {
  sportType: string
  entry: TournamentHistoryEntry
  defaults?: CompetitorDefaults
  onChange: (entry: TournamentHistoryEntry) => void
}) {
  const id = useId()
  const jiuJitsu = isBjj(sportType)
  const results = entry.results ?? []
  const set = (patch: Partial<TournamentHistoryEntry>) => onChange({ ...entry, ...patch })

  return (
    <div className="space-y-4">
      {!entry.url && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}name`} className="mb-1.5">Nombre</Label>
            <Input id={`${id}name`} value={entry.event_name} onChange={(e) => set({ event_name: e.target.value })} placeholder="Ej.: Open Chile Invierno" />
          </div>
          <div>
            <Label htmlFor={`${id}date`} className="mb-1.5">Fecha</Label>
            <Input id={`${id}date`} type="date" value={entry.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} />
          </div>
          <FederationField value={entry.federation} options={getMartialArtsFederationOptions(sportType)} onChange={(federation) => set({ federation })} />
        </div>
      )}

      <div className="space-y-2">
        <p className="font-medium">Resultados</p>
        {results.length > 0 && (
          <ul className="space-y-2">
            {results.map((saved) => {
              const placing: TournamentPlacing = { ...saved, variant: jiuJitsu ? 'bjj' : 'generic' }
              const update = (next: TournamentPlacing) => set({ results: results.map((r) => (r.id === saved.id ? next : r)) })
              return (
                <ResultFields key={saved.id} onRemove={() => set({ results: results.filter((r) => r.id !== saved.id) })}>
                  {jiuJitsu
                    ? <BjjResultFields placing={placing} onChange={update} />
                    : <GenericResultFields sportType={sportType} placing={placing} onChange={update} />}
                </ResultFields>
              )
            })}
          </ul>
        )}
        {entry.achievements?.trim() && (
          <p className="rounded-lg bg-muted/60 px-3 py-2 break-words whitespace-pre-line text-muted-foreground">
            <span className="font-medium text-foreground">Registro anterior (texto):</span> {entry.achievements}
          </p>
        )}
        <Button type="button" variant="outline" size="sm" onClick={() => set({ results: [...results, createEmptyPlacing(sportType, defaults)] })}>
          <Plus /> {results.length > 0 ? 'Agregar otro resultado' : 'Agregar resultado'}
        </Button>
      </div>

      <div>
        <Label htmlFor={`${id}notes`} className="mb-1.5">Notas (opcional)</Label>
        <Input
          id={`${id}notes`}
          value={entry.notes ?? ''}
          onChange={(e) => set({ notes: e.target.value || undefined })}
          placeholder="Enlace a las llaves, observaciones…"
        />
      </div>
    </div>
  )
}

/** Editor de los campeonatos de un alumno. Va dentro de su ficha, que es la que guarda. */
export function MartialArtsTournamentHistory({ sportType, entries, defaults, onChange }: {
  sportType: string
  entries: TournamentHistoryEntry[]
  defaults?: CompetitorDefaults
  onChange: (entries: TournamentHistoryEntry[]) => void
}) {
  return (
    <div className="space-y-5">
      {entries.length === 0 && (
        <p className="text-muted-foreground">Aún no hay ninguno. Agrega cada campeonato con su fecha y sus resultados.</p>
      )}

      {entries.map((entry, i) => {
        const name = entry.event_name || `Campeonato ${i + 1}`
        return (
          <section key={entry.id} aria-label={name} className="space-y-4 border-t pt-4">
            <div className="flex items-center gap-3">
              <h3 className="min-w-0 flex-1 font-semibold break-words">{name}</h3>
              <Button type="button" variant="ghost" size="icon" onClick={() => onChange(entries.filter((e) => e.id !== entry.id))} aria-label={`Eliminar ${name}`} className="-mr-2 text-muted-foreground">
                <Trash2 />
              </Button>
            </div>
            <TournamentFields
              sportType={sportType}
              entry={entry}
              defaults={defaults}
              onChange={(next) => onChange(entries.map((e) => (e.id === entry.id ? next : e)))}
            />
          </section>
        )
      })}

      <Button type="button" variant="outline" onClick={() => onChange([...entries, newTournament()])}>
        <Plus /> Agregar campeonato
      </Button>
    </div>
  )
}
