'use client'

import { useEffect, useReducer } from 'react'

/**
 * Evita que la pantalla se quede con lo viejo después de guardar.
 *
 * React (19.3 canary, el que trae Next 16.1) a veces pierde el aviso de que llegó la parte que esperaba, si llega
 * justo mientras dibuja: lo guardado está listo, pero no aparece hasta que otra cosa cambia en la pantalla, por
 * ejemplo cuando el aviso «Guardado» se va, 4 segundos después. Cualquier cambio hace que lo intente de nuevo, así
 * que al terminar cada respuesta del servidor se hace uno que no se ve. Revisar si sigue haciendo falta al subir Next.
 */
export function LateData() {
  const [, retry] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new PerformanceObserver((list) => {
      const fromServer = list.getEntries().some((e) => (e as PerformanceResourceTiming).initiatorType === 'fetch')
      if (!fromServer) return
      // Un respiro para que React alcance a leer el final de la respuesta.
      clearTimeout(timer)
      timer = setTimeout(retry, 60)
    })
    observer.observe({ type: 'resource' })
    return () => { observer.disconnect(); clearTimeout(timer) }
  }, [])

  return null
}
