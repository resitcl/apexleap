'use client'

import { useId, useMemo, useState, type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  BJJ_AGE_DIVISION_OPTIONS,
  BJJ_BELT_AT_EVENT_OPTIONS,
  BJJ_FORMAT_OPTIONS,
  BJJ_RESULT_WEIGHT_OPTIONS,
  createEmptyPlacing,
  formatTournamentPlacingLine,
  getGenericCategoryOptions,
  MEDAL_OPTIONS,
  type TournamentPlacing,
} from '@/lib/martial-arts-tournament-results'
import {
  getMartialArtsFederationOptions,
  MARTIAL_ARTS_FEDERATION_OTHER,
  type TournamentHistoryEntry,
} from '@/lib/sport-fields'

interface Props {
  sportType: string
  entries: TournamentHistoryEntry[]
  onChange: (entries: TournamentHistoryEntry[]) => void
}

function newEntry(): TournamentHistoryEntry {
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
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-1.5">{label}</Label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="field w-full">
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
  const isPreset = options.some((o) => o.value === value && o.value !== MARTIAL_ARTS_FEDERATION_OTHER)
  // Lo que se escribe en «Otra» se guarda tal cual. Mientras está vacío, solo aquí se sabe que la eligió.
  const [pickedOther, setPickedOther] = useState(false)
  const selected = isPreset ? value : value || pickedOther ? MARTIAL_ARTS_FEDERATION_OTHER : ''

  return (
    <div className="space-y-2 sm:col-span-2">
      <SelectField
        label="Federación o circuito"
        value={selected}
        options={[{ value: '', label: 'Elige una opción' }, ...options]}
        onChange={(v) => {
          const other = v === MARTIAL_ARTS_FEDERATION_OTHER
          setPickedOther(other)
          onChange(other ? '' : v)
        }}
      />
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

/** Un resultado: sus campos, cómo se va a leer y el botón para quitarlo. */
function ResultFields({ preview, onRemove, children }: { preview: string; onRemove: () => void; children: ReactNode }) {
  return (
    <li className="rounded-lg bg-muted/60 p-3">
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      <div className="mt-2 flex items-center gap-2">
        <p className="min-w-0 flex-1 break-words text-muted-foreground">{preview}</p>
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Quitar resultado" className="-mr-1 text-muted-foreground">
          <Trash2 />
        </Button>
      </div>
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
          value={placing.weightClass ?? 'middle'}
          options={BJJ_RESULT_WEIGHT_OPTIONS}
          onChange={(weightClass) => onChange({ ...placing, weightClass })}
          className="sm:col-span-2"
        />
      )}
      <SelectField
        label="División de edad"
        value={placing.ageDivision ?? 'adult'}
        options={BJJ_AGE_DIVISION_OPTIONS}
        onChange={(ageDivision) => onChange({ ...placing, ageDivision })}
      />
      <SelectField
        label="Cinturón en el evento"
        value={placing.belt ?? 'white'}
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
        value={placing.categoryKey ?? categories[0]?.value ?? 'open'}
        options={categories}
        onChange={(categoryKey) => onChange({ ...placing, categoryKey })}
      />
    </>
  )
}

/** Editor de los torneos de un alumno. Va dentro de la ficha, que es la que guarda. */
export function MartialArtsTournamentHistory({ sportType, entries, onChange }: Props) {
  const federationOptions = useMemo(() => getMartialArtsFederationOptions(sportType), [sportType])
  const isBjj = sportType === 'Jiu-Jitsu'

  const updateRow = (id: string, patch: Partial<TournamentHistoryEntry>) => {
    onChange(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  const updateResult = (tournamentId: string, placingId: string, next: TournamentPlacing) => {
    onChange(
      entries.map((e) => {
        if (e.id !== tournamentId) return e
        const results = (e.results ?? []).map((r) => (r.id === placingId ? next : r))
        return { ...e, results }
      })
    )
  }

  const addResult = (tournamentId: string) => {
    const p = createEmptyPlacing(sportType)
    onChange(
      entries.map((e) => {
        if (e.id !== tournamentId) return e
        return { ...e, results: [...(e.results ?? []), p] }
      })
    )
  }

  const removeResult = (tournamentId: string, placingId: string) => {
    onChange(
      entries.map((e) => {
        if (e.id !== tournamentId) return e
        return { ...e, results: (e.results ?? []).filter((r) => r.id !== placingId) }
      })
    )
  }

  const removeRow = (id: string) => {
    onChange(entries.filter((e) => e.id !== id))
  }

  const addRow = () => {
    onChange([...entries, newEntry()])
  }

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground">
        {entries.length === 0
          ? 'Aún no hay torneos registrados. Agrega cada uno con su federación, nombre y fecha, y luego los resultados.'
          : 'Cada torneo lleva su federación, nombre y fecha, y uno o más resultados.'}
      </p>

      {entries.map((row, i) => {
        const results = row.results ?? []
        return (
          <section key={row.id} aria-label={row.event_name || `Torneo ${i + 1}`} className="space-y-4 border-t pt-4">
            <div className="flex items-center gap-3">
              <h3 className="min-w-0 flex-1 font-semibold break-words">{row.event_name || `Torneo ${i + 1}`}</h3>
              <Button type="button" variant="ghost" size="icon" onClick={() => removeRow(row.id)} aria-label="Eliminar torneo" className="-mr-2 text-muted-foreground">
                <Trash2 />
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FederationField
                value={row.federation}
                options={federationOptions}
                onChange={(federation) => updateRow(row.id, { federation })}
              />
              <div>
                <Label htmlFor={`evt-${row.id}`} className="mb-1.5">Nombre del evento</Label>
                <Input
                  id={`evt-${row.id}`}
                  value={row.event_name}
                  onChange={(e) => updateRow(row.id, { event_name: e.target.value })}
                  placeholder="Ej.: São Paulo Open"
                />
              </div>
              <div>
                <Label htmlFor={`dt-${row.id}`} className="mb-1.5">Fecha</Label>
                <Input
                  id={`dt-${row.id}`}
                  type="date"
                  value={row.date ?? ''}
                  onChange={(e) => updateRow(row.id, { date: e.target.value || undefined })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-medium">Resultados</p>
              {results.length > 0 && (
                <ul className="space-y-2">
                  {results.map((pl) => {
                    const placing: TournamentPlacing = { ...pl, variant: isBjj ? 'bjj' : 'generic' }
                    const update = (next: TournamentPlacing) => updateResult(row.id, pl.id, { ...next, variant: placing.variant, id: pl.id })
                    return (
                      <ResultFields key={pl.id} preview={formatTournamentPlacingLine(sportType, placing)} onRemove={() => removeResult(row.id, pl.id)}>
                        {isBjj
                          ? <BjjResultFields placing={placing} onChange={update} />
                          : <GenericResultFields sportType={sportType} placing={placing} onChange={update} />}
                      </ResultFields>
                    )
                  })}
                </ul>
              )}
              {row.achievements?.trim() && (
                <p className="rounded-lg bg-muted/60 px-3 py-2 break-words whitespace-pre-line text-muted-foreground">
                  <span className="font-medium text-foreground">Registro anterior (texto):</span> {row.achievements}
                </p>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => addResult(row.id)}>
                <Plus /> Agregar resultado
              </Button>
            </div>

            <div>
              <Label htmlFor={`nt-${row.id}`} className="mb-1.5">Notas (opcional)</Label>
              <Input
                id={`nt-${row.id}`}
                value={row.notes ?? ''}
                onChange={(e) => updateRow(row.id, { notes: e.target.value || undefined })}
                placeholder="Enlace a las llaves, observaciones…"
              />
            </div>
          </section>
        )
      })}

      <Button type="button" variant="outline" onClick={addRow}>
        <Plus /> Agregar torneo
      </Button>
    </div>
  )
}
