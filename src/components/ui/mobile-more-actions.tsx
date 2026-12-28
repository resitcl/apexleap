'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * En celular guarda las acciones secundarias de la cabecera detrás de "Más acciones", para que la
 * lista no quede bajo una pila de botones. Desde `md` se ven siempre: `contents` las deja como
 * hijas directas de la fila que las contiene.
 *
 * Se ocultan con CSS y no se desmontan porque varias abren su propio diálogo.
 */
export function MobileMoreActions({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-11 gap-2 rounded-xl md:hidden"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        Más acciones
        <ChevronDown className={cn('w-4 h-4 transition-transform', open && 'rotate-180')} />
      </Button>
      <div className={cn('basis-full flex-wrap items-center gap-2 md:contents', open ? 'flex' : 'hidden')}>
        {children}
      </div>
    </>
  )
}
