'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Filtros con varios campos. En computador se ven siempre; en celular quedan tras un botón para que la
 * lista no empiece a media pantalla. Si hay alguno puesto, parte abierto.
 */
export function FilterPanel({ children, active = 0 }: { children: ReactNode; active?: number }) {
  const [open, setOpen] = useState(active > 0)
  return (
    <div>
      <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="w-full md:hidden">
        Filtros{active > 0 && ` (${active})`}
        <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
      </Button>
      <div className={cn(open ? 'max-md:mt-3' : 'max-md:hidden')}>{children}</div>
    </div>
  )
}
