'use client'

import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Search, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Buscador, filtros rápidos y «Filtros» de una lista. Todo queda en la dirección de la página: se puede
 * compartir y el botón Atrás lo respeta.
 */
export function ListFilters({ searchLabel, chips, fields, active = 0 }: {
  /** Por qué se puede buscar: «Nombre, correo o RUT». Se guarda en `?search=`. */
  searchLabel: string
  /** `FilterRow` con sus `FilterLink`. */
  chips?: ReactNode
  /** Campos que van tras el botón «Filtros»; el `name` de cada uno es su parámetro en la dirección. */
  fields?: ReactNode
  /** Cuántos de esos campos están en uso. */
  active?: number
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const search = params.get('search') ?? ''
  const [open, setOpen] = useState(active > 0)
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // «Quitar filtros» y el botón Atrás cambian la búsqueda sin pasar por el campo.
  useEffect(() => {
    const input = inputRef.current
    if (input && input !== document.activeElement) input.value = search
  }, [search])

  function hrefWith(changes: Record<string, string>) {
    // La dirección se lee al aplicar: mientras se escribía pudo cambiar otro filtro.
    const next = new URLSearchParams(window.location.search)
    next.delete('page')
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    const query = next.toString()
    return `${pathname}${query && `?${query}`}`
  }

  function type(value: string) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => router.replace(hrefWith({ search: value.trim() }), { scroll: false }), 350)
  }

  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = [...new FormData(e.currentTarget)].map(([name, value]) => [name, String(value).trim()])
    router.push(hrefWith(Object.fromEntries(values)), { scroll: false })
  }

  function clear(form: HTMLFormElement | null) {
    if (!form) return
    router.push(hrefWith(Object.fromEntries([...new FormData(form).keys()].map((name) => [name, '']))), { scroll: false })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
        {/* Con filtros al lado va más angosto, para que quepan en una línea a 1280 px. */}
        <div className={cn('relative min-w-0 flex-1 md:flex-none', chips ? 'md:w-54' : 'md:w-65')}>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" />
          <input
            ref={inputRef}
            type="search"
            aria-label={`Buscar por ${searchLabel.toLowerCase().replace('rut', 'RUT')}`}
            placeholder={searchLabel}
            autoComplete="off"
            defaultValue={search}
            onChange={(e) => type(e.target.value)}
            className="field w-full rounded-full pl-9 md:h-10 md:pr-1.5"
          />
        </div>
        {chips && <div className="min-w-0 max-md:order-last max-md:w-full md:flex-1">{chips}</div>}
        {fields && (
          <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={cn(!chips && 'md:ml-auto')}>
            <SlidersHorizontal />
            Filtros
            {active > 0 && <span className="font-normal text-muted-foreground tabular-nums">{active}</span>}
          </Button>
        )}
      </div>

      {fields && open && (
        // Con otra dirección, los campos parten de nuevo con los valores que llegan del servidor.
        <form key={params.toString()} onSubmit={apply} className="sheet origin-top p-5 duration-300 ease-fluid animate-in fade-in-0 slide-in-from-top-2 md:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{fields}</div>
          <div className="mt-5 flex flex-wrap gap-2 max-md:[&>*]:flex-1">
            <Button type="submit">Aplicar</Button>
            {active > 0 && (
              <Button type="button" variant="ghost" onClick={(e) => clear(e.currentTarget.form)}>Quitar filtros</Button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}

/** Campo del panel «Filtros», con su nombre encima. */
export function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5 font-medium', className)}>
      {label}
      {children}
    </label>
  )
}

/** Desde y hasta, en una sola línea. */
export function FilterRange({ label, from, to, className }: {
  label: string
  from: ComponentProps<'input'>
  to: ComponentProps<'input'>
  className?: string
}) {
  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="flex items-center gap-2">
        <input aria-label={`${label}, desde`} {...from} className="field w-0 min-w-0 flex-1" />
        <span aria-hidden className="text-subtle-foreground">a</span>
        <input aria-label={`${label}, hasta`} {...to} className="field w-0 min-w-0 flex-1" />
      </div>
    </fieldset>
  )
}
