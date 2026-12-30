'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { plain } from '@/lib/search-text'

/** Buscador y casillas para elegir a quiénes se les registra la asistencia. */
export function AthletePicker({ athletes, selected, onChange, people, present = [], withSelectAll }: {
  athletes: { id: string; name: string }[]
  selected: string[]
  onChange: (ids: string[]) => void
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
  /** Quienes ya tienen la asistencia: se ven, pero no se pueden elegir. */
  present?: string[]
  withSelectAll?: boolean
}) {
  const [search, setSearch] = useState('')
  const shown = athletes.filter((a) => plain(a.name).includes(plain(search)))
  const allSelected = shown.length > 0 && shown.every((a) => selected.includes(a.id))

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex gap-2">
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label={`Buscar ${people}`}
          placeholder="Buscar por nombre"
        />
        {withSelectAll && (
          <Button
            type="button"
            variant="outline"
            disabled={shown.length === 0}
            onClick={() => onChange(allSelected ? [] : [...new Set([...selected, ...shown.map((a) => a.id)])])}
          >
            {allSelected ? 'Quitar todos' : 'Elegir todos'}
          </Button>
        )}
      </div>
      <ul className="max-h-80 min-h-40 overflow-y-auto rounded-lg border">
        {shown.map((a) => {
          const isPresent = present.includes(a.id)
          return (
            <li key={a.id} className="border-row not-first:border-t">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 hover:bg-accent has-disabled:cursor-default has-disabled:hover:bg-transparent">
                <input
                  type="checkbox"
                  checked={isPresent || selected.includes(a.id)}
                  disabled={isPresent}
                  onChange={(e) => onChange(e.target.checked ? [...selected, a.id] : selected.filter((id) => id !== a.id))}
                  className="size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                {isPresent && <span className="shrink-0 text-muted-foreground">Ya presente</span>}
              </label>
            </li>
          )
        })}
        {shown.length === 0 && (
          <li className="px-3 py-6 text-center text-muted-foreground">
            {athletes.length === 0 ? `Aún no hay ${people}.` : 'No hay nadie con ese nombre.'}
          </li>
        )}
      </ul>
    </div>
  )
}
