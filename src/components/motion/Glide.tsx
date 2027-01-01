'use client'

import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

const CHOSEN = '[aria-current]:not([aria-current="false"]), [aria-pressed="true"]'
const OPTION = 'a[href], button'

type Place = { left: number; top: number; width: number; height: number }

/** Dónde quedó cada marca. Al cambiar de página el menú de pestañas es otro, y la marca sigue desde aquí. */
const lastPlaces = new Map<string, { place: Place; at: number }>()
/** Pasado este rato ya no es el mismo gesto: la marca aparece en su lugar, sin viajar. */
const SAME_GESTURE_MS = 15_000

/**
 * La marca de lo elegido en un grupo de opciones (menú, pestañas, filtros): una sola pieza que se desliza
 * de una a otra apenas se toca, sin esperar a la página.
 *
 * Va como primer hijo de un contenedor `relative`, y sigue a la opción con `aria-current` o `aria-pressed`.
 * Mientras no carga el JavaScript la opción se marca sola: su estilo propio se apaga con `in-data-glide:`.
 */
export function Glide({ id, className }: {
  /** Igual en todas las páginas donde está el mismo grupo. */
  id: string
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const mark = ref.current
    const group = mark?.parentElement
    if (!mark || !group) return

    const measure = (option: Element): Place => {
      const box = group.getBoundingClientRect()
      const at = option.getBoundingClientRect()
      return {
        left: at.left - box.left - group.clientLeft + group.scrollLeft,
        top: at.top - box.top - group.clientTop + group.scrollTop,
        width: at.width,
        height: at.height,
      }
    }
    const put = ({ left, top, width, height }: Place, glide: boolean) => {
      mark.style.transitionProperty = glide ? '' : 'none'
      mark.style.width = `${width}px`
      mark.style.height = `${height}px`
      mark.style.transform = `translate(${left}px, ${top}px)`
      mark.style.opacity = '1'
      if (!glide) mark.getBoundingClientRect() // Aplica el salto antes de volver a encender la transición.
    }

    let touched: Element | null = null
    const follow = (glide = true) => {
      const option = touched?.isConnected ? touched : group.querySelector(CHOSEN)
      if (!option || !option.getBoundingClientRect().width) {
        mark.style.opacity = '0'
        delete group.dataset.glide
        return
      }
      const place = measure(option)
      put(place, glide && group.dataset.glide !== undefined)
      group.dataset.glide = ''
      lastPlaces.set(id, { place, at: Date.now() })
    }

    const last = lastPlaces.get(id)
    if (last && Date.now() - last.at < SAME_GESTURE_MS && group.querySelector(CHOSEN)) {
      put(last.place, false)
      group.dataset.glide = ''
    }
    follow()

    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const option = (e.target as Element).closest(OPTION)
      // Un botón que solo abre algo no es una opción del grupo.
      if (!option || !group.contains(option) || (option.tagName === 'BUTTON' && !option.hasAttribute('aria-pressed'))) return
      touched = option
      follow()
    }
    const changed = new MutationObserver(() => { touched = null; follow() })
    const resized = new ResizeObserver(() => follow(false))
    group.addEventListener('click', onClick)
    changed.observe(group, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed'] })
    resized.observe(group)
    return () => {
      // Si se va a mitad de camino, la marca de la página que llega sigue desde donde iba.
      if (mark.getBoundingClientRect().width) lastPlaces.set(id, { place: measure(mark), at: Date.now() })
      group.removeEventListener('click', onClick)
      changed.disconnect()
      resized.disconnect()
      delete group.dataset.glide
    }
  }, [id])

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn('pointer-events-none absolute top-0 left-0 opacity-0 transition-[transform,width,height,opacity] duration-[420ms] ease-fluid', className)}
    />
  )
}
