'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

const SLIDE_MS = 520
const ARRIVE_MS = 700

type Slide = { from: number; to: number; at: number }

/** Dónde quedó la hoja de la página que se fue: la que llega sigue desde ahí. */
let last: { top: number; path: string; titled: boolean; slide: Slide | null } | null = null
/** Alto de la zona de color en cada página ya visitada: apenas se toca el enlace, la hoja parte a su lugar. */
const stageHeights = new Map<string, number>()
/** Todas las fichas de un mismo tipo miden casi lo mismo: la primera sirve para las demás. */
const kindOf = (path: string) => path.replace(/\/[^/]*\d[^/]*/g, '/:id')
/** Páginas con cifras arriba. La primera vez no se sabe cuánto ocupan, así que la hoja espera: si no, subiría para volver a bajar. */
const WITH_FIGURES = /^\/(super-admin(\/billing)?|dashboard(\/(payments|subscriptions|documents|inventory|stats|athlete(\/(payments|attendance))?))?)$/

/**
 * La hoja con el contenido de la página. Al cambiar de página es la misma pieza que sube o baja hasta su nuevo
 * lugar, con lo suyo ya escrito. No se toma foto de ninguna de las dos páginas, así que nunca quedan encimadas
 * y todo responde al toque mientras se mueve.
 */
export function Sheet({ loading, className, children }: { loading?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const path = usePathname()

  useLayoutEffect(() => {
    const sheet = ref.current
    const page = sheet?.parentElement
    const stage = page?.firstElementChild
    const main = sheet?.closest('main')
    if (!sheet || !page || !(stage instanceof HTMLElement) || !main) return

    const before = last
    let slide: Slide | null = null
    let motion: Animation | undefined
    let settled: ReturnType<typeof setTimeout> | undefined

    if (before) {
      if (before.path !== path && !window.location.hash) main.scrollTop = 0
      if (loading) {
        const height = stageHeights.get(kindOf(path)) ?? (WITH_FIGURES.test(path) ? before.top - stage.getBoundingClientRect().top : 0)
        stage.style.minHeight = `${Math.max(0, height)}px`
      }

      page.dataset.arrive = loading ? 'loading' : before.titled ? '' : 'all'
      settled = setTimeout(() => { delete page.dataset.arrive }, ARRIVE_MS)

      const to = sheet.getBoundingClientRect().top
      const now = performance.now()
      // Si llegó el contenido a mitad de camino y el destino es el mismo, el viaje sigue sin frenar.
      const same = before.slide && now - before.slide.at < SLIDE_MS && Math.abs(before.slide.to - to) < 1 ? before.slide : null
      const from = same?.from ?? Math.max(before.top, main.getBoundingClientRect().top)
      const distance = from - to

      if (Math.abs(distance) > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        slide = { from, to, at: same?.at ?? now }
        // Si sube, lo que sobra por abajo no debe alargar la página; si baja, la hoja tiene que alcanzar hasta el final.
        if (distance > 0) page.style.overflowY = 'clip'
        else sheet.style.boxShadow = `0 ${-distance}px 0 0 var(--canvas)`
        motion = sheet.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }], {
          duration: SLIDE_MS,
          easing: getComputedStyle(sheet).getPropertyValue('--ease-fluid').trim() || 'ease-out',
        })
        motion.currentTime = now - slide.at
        motion.onfinish = () => {
          page.style.overflowY = ''
          sheet.style.boxShadow = ''
        }
      }
    }

    return () => {
      const { top, width } = sheet.getBoundingClientRect()
      if (width) {
        last = { top, path, titled: !!stage.querySelector('h1'), slide }
        if (!loading) stageHeights.set(kindOf(path), stage.offsetHeight)
      }
      motion?.cancel()
      clearTimeout(settled)
      page.style.overflowY = ''
      sheet.style.boxShadow = ''
    }
  }, [loading, path])

  return (
    <div
      ref={ref}
      data-canvas
      className={cn(
        'relative isolate -mx-(--gutter-x) flex grow flex-col gap-6 rounded-t-[1.75rem] bg-canvas px-(--gutter-x) pt-6 pb-[calc(2rem+var(--nav-space))] md:gap-7 md:rounded-tr-none md:rounded-tl-[2.5rem] md:pt-8',
        className,
      )}
    >
      {children}
    </div>
  )
}
