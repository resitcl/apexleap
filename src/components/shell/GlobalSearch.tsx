'use client'

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { searchAthletes, type AthleteHit } from '@/lib/actions/global-search'
import { plain } from '@/lib/search-text'
import { cn } from '@/lib/utils'
import { initials } from './ClubMark'
import { NavIcon } from './nav-icons'
import { useShell } from './shell-context'

type Option = { key: string; group: string; label: string; detail?: string; href: string; icon: ReactNode; text: string }

/** Otras formas de llamar a cada pantalla, incluido el nombre que tenía en el menú anterior. */
const ALIASES: Record<string, string> = {
  '/dashboard': 'dashboard resumen panel',
  '/dashboard/athletes': 'alumnos jugadores atletas',
  '/dashboard/athletes/pending': 'inscripciones pendientes aprobar',
  '/dashboard/graduations': 'cinturones grados progresion configurar clases requisitos',
  '/dashboard/calendar': 'horarios sesiones eventos',
  '/dashboard/attendance': 'check-in qr presentes',
  '/dashboard/coach': 'entrenador profesor salud lesiones',
  '/dashboard/coach/board': 'tactica jugadas',
  '/dashboard/rosters': 'nominas convocatorias citaciones',
  '/dashboard/competitions': 'torneos campeonatos competencias',
  '/dashboard/tournaments': 'torneos smoothcomp medallas',
  '/dashboard/payments': 'cuotas mensualidades deudas vencidos',
  '/dashboard/finances': 'administracion financiera ingresos egresos gastos',
  '/dashboard/stats': 'analytics estadisticas',
  '/dashboard/communications': 'comunicaciones correos avisos',
  '/dashboard/media': 'media hub videos fotos',
  '/dashboard/settings': 'nombre logo color club',
  '/dashboard/settings/team': 'permisos entrenadores profesores invitar administradores',
  '/dashboard/settings?tab=payments': 'banco transferencia flow mercado pago',
  '/dashboard/settings?tab=templates': 'plantillas automaticos',
  '/dashboard/settings/agreements': 'contratos terminos firma',
  '/dashboard/settings/landing': 'landing page sitio publico',
}

/** Buscador del club: pantallas, acciones frecuentes y alumnos. Se abre con ⌘K o Ctrl+K. */
export function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-4 translate-y-0 gap-0 overflow-hidden p-0 sm:top-[12vh] sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Buscar</DialogTitle>
        {/* Se monta al abrir: cada búsqueda parte en blanco. */}
        <SearchBox onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function SearchBox({ onDone }: { onDone: () => void }) {
  const router = useRouter()
  const { menu } = useShell()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const [hits, setHits] = useState<AthleteHit[]>([])
  const [searching, setSearching] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(0)
  const peopleLabel = menu.sections.find((s) => s.id === 'people')?.label ?? 'Alumnos'

  const shortcuts = useMemo(() => buildShortcuts(menu.sections), [menu.sections])
  const words = plain(query).split(/\s+/).filter(Boolean)
  const options: Option[] = words.length === 0
    ? shortcuts.filter((o) => o.group === 'Acciones' || o.detail === undefined)
    : [
        ...hits.map((a) => ({
          key: a.id,
          group: peopleLabel,
          label: a.name,
          detail: a.email ?? undefined,
          href: `/dashboard/athletes/${a.id}`,
          text: '',
          icon: <span aria-hidden className="grid size-7 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{initials(a.name)}</span>,
        })),
        ...shortcuts.filter((o) => words.every((w) => o.text.includes(w))),
      ]
  const selected = Math.min(cursor, options.length - 1)

  function type(value: string) {
    setQuery(value)
    setCursor(0)
    clearTimeout(timer.current)
    const id = ++latest.current
    if (value.trim().length < 2) {
      setHits([])
      setSearching(false)
      return
    }
    setSearching(true)
    timer.current = setTimeout(async () => {
      const found = await searchAthletes(value).catch(() => [])
      // Una respuesta lenta no puede pisar la de lo último que se escribió.
      if (id !== latest.current) return
      setHits(found)
      setSearching(false)
    }, 200)
  }

  function go(option: Option | undefined) {
    if (!option) return
    onDone()
    router.push(option.href)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      if (options.length) setCursor((selected + step + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(options[selected])
    }
  }

  return (
    <>
      <div className="flex h-13 items-center gap-3 px-4">
        {searching
          ? <Loader2 aria-hidden className="size-[18px] shrink-0 animate-spin text-subtle-foreground" />
          : <Search aria-hidden className="size-[18px] shrink-0 text-subtle-foreground" />}
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={options.length ? `${listId}-${selected}` : undefined}
          aria-label="Buscar"
          placeholder={`Buscar ${peopleLabel.toLowerCase()}, pantallas o acciones`}
          autoComplete="off"
          value={query}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle-foreground md:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      <ul id={listId} role="listbox" aria-label="Resultados" className="max-h-[min(24rem,60dvh)] overflow-y-auto border-t p-1.5">
        {options.map((option, i) => (
          <li key={option.key} role="presentation">
            {option.group !== options[i - 1]?.group && (
              <p role="presentation" className="px-2.5 pt-2.5 pb-1 text-xs font-medium text-subtle-foreground">{option.group}</p>
            )}
            <div
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selected}
              ref={i === selected ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
              onMouseMove={() => i !== selected && setCursor(i)}
              onClick={() => go(option)}
              className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm md:min-h-10', i === selected && 'bg-accent')}
            >
              <span className="grid size-7 shrink-0 place-items-center text-muted-foreground">{option.icon}</span>
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{option.label}</span>
                {option.detail && <span className="text-muted-foreground"> · {option.detail}</span>}
              </span>
            </div>
          </li>
        ))}
        {options.length === 0 && (
          <li className="px-2.5 py-6 text-center text-sm text-muted-foreground" role="presentation">
            {searching ? 'Buscando…' : `Nada coincide con «${query.trim()}».`}
          </li>
        )}
      </ul>
    </>
  )
}

function buildShortcuts(sections: ReturnType<typeof useShell>['menu']['sections']): Option[] {
  const has = (id: string) => sections.some((s) => s.id === id)
  const people = sections.find((s) => s.id === 'people')?.label ?? 'Alumnos'
  const plus = <Plus aria-hidden strokeWidth={1.75} className="size-[18px]" />

  const actions: [string, string, boolean][] = [
    ['Registrar pago', '/dashboard/payments/new', has('billing')],
    [`Agregar ${people.toLowerCase()}`, '/dashboard/athletes/new', has('people')],
    ['Asignar plan', '/dashboard/subscriptions/new', has('billing')],
    ['Agregar clase', '/dashboard/calendar/new', has('classes')],
  ]

  return [
    ...actions.filter(([, , allowed]) => allowed).map(([label, href]) => ({
      key: href, group: 'Acciones', label, href, icon: plus, text: plain(`${label} nuevo nueva crear`),
    })),
    ...sections.flatMap((section) =>
      section.tabs.map((tab, i) => ({
        key: tab.href,
        group: 'Ir a',
        // La primera pestaña representa a la sección; las demás dicen de cuál son.
        label: i === 0 ? section.label : tab.label,
        detail: i === 0 ? undefined : section.label,
        href: tab.href,
        icon: <NavIcon name={section.icon} className="size-[18px]" />,
        text: plain(`${section.label} ${tab.label} ${ALIASES[tab.href] ?? ''}`),
      })),
    ),
  ]
}
