'use client'

import { useEffect, useRef, useState } from 'react'

const DURATION_MS = 650
const NUMBER = /\d[\d.]*/

const read = (text: string) => {
  const found = text.match(NUMBER)?.[0]
  return found ? Number(found.replace(/\./g, '')) : null
}

/**
 * Una cifra que, si cambia mientras se está mirando, avanza hasta la nueva: al registrar un pago se ve
 * subir lo cobrado. Al abrir la página se muestra de una vez, sin contar desde cero.
 */
export function Figure({ text }: { text: string }) {
  const [shown, setShown] = useState(text)
  const current = useRef(text)

  useEffect(() => {
    const from = read(current.current)
    const to = read(text)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const show = (value: string) => {
      current.current = value
      setShown(value)
    }
    if (from === null || to === null || from === to || still) {
      frame = requestAnimationFrame(() => show(text))
      return () => cancelAnimationFrame(frame)
    }
    // Avanza en pasos redondos: un total que sube $30.000 pasa por miles, no por cada peso.
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(to - from))) - 1)
    const start = performance.now()
    const step = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / DURATION_MS))
      if (t === 1) return show(text)
      const eased = 1 - (1 - t) ** 3
      const now = Math.round((from + (to - from) * eased) / unit) * unit
      show(text.replace(NUMBER, now.toLocaleString('es-CL')))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [text])

  // Los pasos intermedios son solo para la vista: un lector de pantalla lee la cifra final.
  return shown === text ? text : <><span aria-hidden>{shown}</span><span className="sr-only">{text}</span></>
}
