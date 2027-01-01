'use client'

import { useSyncExternalStore, ViewTransition, type ReactNode } from 'react'
import { hasTouched, onFirstTouch } from './TapOrigin'

/**
 * Fila de una lista que cambia en la pantalla: si sale, se retira, y las demás ocupan su lugar.
 *
 * Recién se activa cuando la persona toca algo. Si no, React también anima el momento en que la página
 * cobra vida: no se ve nada, pero las filas quedan sin responder al toque mientras dura.
 */
export function LiveRow({ children }: { children: ReactNode }) {
  const active = useSyncExternalStore(onFirstTouch, hasTouched, () => false)
  return <ViewTransition enter="row-in" exit="row-out" update={active ? 'row' : 'none'} default="none">{children}</ViewTransition>
}
