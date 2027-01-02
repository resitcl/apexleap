'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, Ellipsis } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** El ancho de la lista (`w-60`). */
const LIST_WIDTH = 240

/**
 * Menú «Más» de una pantalla: exportar, importar y todo lo que no es la tarea principal.
 *
 * Recibe los botones tal como existen y los muestra como opciones de una lista. No es un menú de
 * Radix a propósito: ese desmonta su contenido al cerrarse, y varias de estas acciones abren un
 * diálogo propio que se cerraría con él. Aquí la lista solo se oculta y el diálogo sigue vivo.
 */
export function MoreActions({ children, className }: { children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  // Cuelga del borde derecho del botón, salvo que el botón esté tan a la izquierda que se saldría de la pantalla.
  const [fromLeft, setFromLeft] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    options(listRef.current)[0]?.focus()
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
      rootRef.current?.querySelector('button')?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = options(listRef.current)
      const step = e.key === 'ArrowDown' ? 1 : -1
      const index = items.indexOf(document.activeElement as HTMLElement)
      items[(index + step + items.length) % items.length]?.focus()
    }
  }

  return (
    <div ref={rootRef} onKeyDown={onKeyDown} className={cn('relative', className)}>
      <Button type="button" variant="outline" aria-expanded={open} aria-label="Más acciones" onClick={(e) => { setFromLeft(e.currentTarget.getBoundingClientRect().right < LIST_WIDTH); setOpen((v) => !v) }}>
        <Ellipsis className="md:hidden" />
        <span className="max-md:hidden">Más</span>
        <ChevronDown className="max-md:hidden" />
      </Button>
      <div
        ref={listRef}
        hidden={!open}
        // Elegir una opción cierra la lista; lo que pasa dentro de un diálogo abierto no llega aquí.
        onClick={(e) => { if (listRef.current?.contains(e.target as Node)) setOpen(false) }}
        className={cn(
          'off-stage absolute top-full z-40 mt-1.5 flex w-60 flex-col rounded-2xl bg-popover p-1.5 shadow-float duration-250 ease-fluid animate-in fade-in-0 zoom-in-90 [&[hidden]]:hidden',
          fromLeft ? 'left-0 origin-top-left' : 'right-0 origin-top-right',
          // Los botones pierden su forma y pasan a ser filas de la lista.
          '[&_[data-slot=button]]:h-11 [&_[data-slot=button]]:w-full [&_[data-slot=button]]:justify-start [&_[data-slot=button]]:gap-2.5 [&_[data-slot=button]]:rounded-lg [&_[data-slot=button]]:shadow-none [&_[data-slot=button]]:active:scale-100 [&_[data-slot=button]]:bg-transparent [&_[data-slot=button]]:px-2.5 [&_[data-slot=button]]:text-sm [&_[data-slot=button]]:font-medium [&_[data-slot=button]]:text-popover-foreground [&_[data-slot=button]:hover]:bg-accent [&_[data-slot=button]:focus-visible]:bg-accent md:[&_[data-slot=button]]:h-9',
          '[&_[data-slot=button]_svg]:text-muted-foreground',
        )}
      >
        {children}
      </div>
    </div>
  )
}

function options(list: HTMLElement | null): HTMLElement[] {
  return [...(list?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)') ?? [])]
    // Un botón dentro de un enlace es una sola opción.
    .filter((el) => !el.parentElement?.closest('a[href]'))
}
