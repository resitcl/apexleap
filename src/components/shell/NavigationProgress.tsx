'use client'

import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'

/** Si la página no llega en este plazo, la barra se retira: algo la detuvo y no debe quedar girando. */
const GIVE_UP_MS = 12_000

/**
 * Línea de avance arriba de la pantalla desde que se toca un enlace hasta que la página cambia.
 * Cubre también los filtros, que cambian la dirección sin pasar por la pantalla de carga.
 */
export function NavigationProgress() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const here = `${pathname}?${search}`
  const [leaving, setLeaving] = useState<string | null>(null)
  const active = leaving === here

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented && !(e.target as Element).closest?.('a[href]')) return
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      const url = new URL(link.href, location.href)
      const same = url.pathname === location.pathname && url.search === location.search
      if (url.origin !== location.origin || same || url.pathname.startsWith('/api/')) return
      setLeaving(`${location.pathname}?${new URLSearchParams(location.search)}`)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setLeaving(null), GIVE_UP_MS)
    return () => clearTimeout(timer)
  }, [active])

  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-primary',
        // Aparece con retraso: si la página responde al tiro, no alcanza a parpadear.
        active ? 'scale-x-90 opacity-100 transition-[transform,opacity] delay-150 duration-[8s] ease-out motion-reduce:transition-none' : 'scale-x-0 opacity-0',
      )}
    />
  )
}
