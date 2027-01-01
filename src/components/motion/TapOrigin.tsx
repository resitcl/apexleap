'use client'

import { useEffect } from 'react'

let touched = false
const waiting = new Set<() => void>()

/** Si la persona ya tocó algo desde que abrió la app. */
export const hasTouched = () => touched
export function onFirstTouch(notify: () => void) {
  waiting.add(notify)
  return () => { waiting.delete(notify) }
}

/**
 * Anota dónde se tocó por última vez, para que la ventana que se abra nazca desde ahí (ver
 * `window-motion` en `globals.css`). Con el teclado vale el centro de lo que estaba enfocado.
 */
export function TapOrigin() {
  useEffect(() => {
    const root = document.documentElement
    const set = (x: number, y: number) => {
      root.style.setProperty('--tap-x', `${Math.round(x)}px`)
      root.style.setProperty('--tap-y', `${Math.round(y)}px`)
      if (touched) return
      touched = true
      waiting.forEach((notify) => notify())
    }
    const onPointer = (e: PointerEvent) => set(e.clientX, e.clientY)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      const box = document.activeElement?.getBoundingClientRect()
      if (box?.width) set(box.left + box.width / 2, box.top + box.height / 2)
    }
    document.addEventListener('pointerdown', onPointer, { capture: true, passive: true })
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [])
  return null
}
