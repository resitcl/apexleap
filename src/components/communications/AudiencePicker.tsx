'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/page-kit'
import type { CommunicationsAthlete } from '@/lib/actions/communications'
import { plain } from '@/lib/search-text'
import type { AudienceDraft } from './audience'

type Option = { id: string; name: string }

/** Paso 1: a todos, a un grupo que cumpla algo o a personas elegidas una a una. */
export function AudiencePicker({ draft, onChange, athletes, plans, categories, people }: {
  draft: AudienceDraft
  onChange: (draft: AudienceDraft) => void
  athletes: CommunicationsAthlete[]
  plans: Option[]
  categories: Option[]
  /** «alumnos», «jugadores»… */
  people: string
}) {
  const [search, setSearch] = useState('')
  const set = (patch: Partial<AudienceDraft>) => onChange({ ...draft, ...patch })

  const text = plain(search).trim()
  const listed = athletes.filter((a) => !text || plain(a.name).includes(text) || plain(a.email).includes(text))
  const notActive = athletes.filter((a) => a.status !== 'active').length

  const toggle = (id: string) =>
    set({ athleteIds: draft.athleteIds.includes(id) ? draft.athleteIds.filter((x) => x !== id) : [...draft.athleteIds, id] })

  const field = (label: string, key: 'status' | 'subscriptionStatus' | 'planId' | 'categoryId', options: Option[]) => (
    <label className="grid content-start gap-1.5">
      <span className="leading-none font-medium">{label}</span>
      <select value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} className="field w-full">
        <option value="">Cualquiera</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  )

  return (
    <div className="space-y-4">
      <div role="group" aria-label="A quién" className="flex flex-wrap gap-2">
        {([['all', 'Todos'], ['filter', 'Un grupo'], ['selection', 'Elegir personas']] as const).map(([type, label]) => (
          <button key={type} type="button" aria-pressed={draft.type === type} onClick={() => set({ type })} className={chipClass(draft.type === type)}>
            {label}
          </button>
        ))}
      </div>

      {draft.type === 'all' && notActive > 0 && (
        <p className="text-muted-foreground">
          Incluye a {notActive} {notActive === 1 ? 'que no está activo' : 'que no están activos'}. Para dejarlos fuera, elige «Un grupo».
        </p>
      )}

      {draft.type === 'filter' && (
        <div className="grid gap-4 sm:grid-cols-2">
          {field('Estado', 'status', [
            { id: 'active', name: 'Activo' },
            { id: 'inactive', name: 'Inactivo' },
            { id: 'suspended', name: 'Suspendido' },
          ])}
          {field('Suscripción', 'subscriptionStatus', [
            { id: 'active', name: 'Con plan activo' },
            { id: 'overdue', name: 'Con pagos vencidos' },
            { id: 'none', name: 'Sin plan activo' },
          ])}
          {field('Plan', 'planId', plans)}
          {categories.length > 0 && field('Categoría', 'categoryId', categories)}
        </div>
      )}

      {draft.type === 'selection' && (
        <div className="space-y-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={`Buscar ${people}`}
            placeholder="Buscar por nombre o correo"
            className="field w-full"
          />
          <ul className="max-h-72 overflow-y-auto rounded-lg border">
            {listed.map((a) => (
              <li key={a.id} className="border-row not-first:border-t">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-accent">
                  <input type="checkbox" checked={draft.athleteIds.includes(a.id)} onChange={() => toggle(a.id)} className="size-4 shrink-0 accent-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{a.email?.trim() || 'Sin correo'}</span>
                  </span>
                </label>
              </li>
            ))}
            {listed.length === 0 && <li className="px-3 py-6 text-center text-muted-foreground">Nadie coincide con esa búsqueda.</li>}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-muted-foreground">
              {draft.athleteIds.length === 1 ? '1 persona elegida' : `${draft.athleteIds.length} personas elegidas`}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={() => set({ athleteIds: athletes.map((a) => a.id) })}>Marcar a todos</Button>
            {draft.athleteIds.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => set({ athleteIds: [] })}>Quitar a todos</Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
