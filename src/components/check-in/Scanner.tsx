'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import jsQR from 'jsqr'
import { Loader2, X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/ui/dialog'
import { checkInPath } from '@/lib/attendance/qr-path'

/** Lado del cuadro que se analiza, en píxeles: alcanza para leer un código a un par de pasos sin demorar al celular. */
const SIZE = 640
const EVERY_MS = 120

function cameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') {
    return 'Falta tu permiso para usar la cámara. Toca «Intentar de nuevo» y elige «Permitir». Si no te pregunta, actívala en los ajustes del celular.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No encontramos una cámara en este equipo.'
  if (name === 'NotReadableError') return 'Otra app está usando la cámara. Ciérrala e inténtalo de nuevo.'
  return 'No se pudo abrir la cámara.'
}

/** La cámara a pantalla completa. Apenas lee el código de la sede, abre la pantalla que marca la asistencia. */
export function Scanner() {
  const router = useRouter()
  const video = useRef<HTMLVideoElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'opening' | 'reading' | 'found'>('opening')
  const [wrong, setWrong] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let over = false
    const stop = () => stream?.getTracks().forEach((track) => track.stop())

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const context = canvas.getContext('2d', { willReadFrequently: true })

    function read() {
      const view = video.current
      if (over || !view) return
      if (context && view.videoWidth > 0) {
        // Solo el centro, que es lo que se ve en el recuadro.
        const side = Math.min(view.videoWidth, view.videoHeight)
        context.drawImage(view, (view.videoWidth - side) / 2, (view.videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE)
        const code = jsQR(context.getImageData(0, 0, SIZE, SIZE).data, SIZE, SIZE, { inversionAttempts: 'dontInvert' })
        const path = code && checkInPath(code.data)
        if (path) {
          over = true
          stop()
          setStatus('found')
          router.push(path)
          return
        }
        if (code?.data) setWrong(true)
      }
      timer = setTimeout(read, EVERY_MS)
    }

    async function open() {
      try {
        // Sin conexión segura el navegador ni siquiera ofrece la cámara.
        if (!navigator.mediaDevices) throw new Error('sin cámara')
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } },
        })
        stream = opened
        if (over || !video.current) return stop()
        video.current.srcObject = opened
        await video.current.play()
        if (over) return
        setStatus('reading')
        read()
      } catch (err) {
        stop()
        if (!over) setFailed(cameraError(err))
      }
    }
    void open()

    // Al volver de otra app, el celular puede haber cortado la cámara.
    const back = () => {
      if (document.visibilityState === 'visible' && !over && stream?.getTracks().some((track) => track.readyState === 'ended')) setAttempt((n) => n + 1)
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      over = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      stop()
    }
  }, [attempt, router])

  return (
    <DialogPortal>
      <DialogPrimitive.Content className="fixed inset-0 z-50 overflow-hidden bg-black text-base text-white outline-none">
        <video ref={video} muted playsInline aria-hidden className={status === 'reading' ? 'size-full object-cover' : 'size-full object-cover opacity-0'} />

        {/* Lo que rodea al recuadro se oscurece con la sombra del mismo recuadro. */}
        {!failed && (
          <div aria-hidden className="absolute top-1/2 left-1/2 size-[min(17rem,70vw,50dvh)] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] border-[3px] border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.55)]" />
        )}

        <div className="absolute inset-x-0 top-0 flex items-start gap-3 px-5 pt-[calc(env(safe-area-inset-top)+1rem)]">
          <div className="min-w-0 flex-1 pt-1.5">
            <DialogPrimitive.Title className="display text-[2rem] text-white">Escanear</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 text-white/85">Apunta al código QR de la sede.</DialogPrimitive.Description>
          </div>
          <DialogPrimitive.Close className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-black outline-none focus-visible:ring-[3px] focus-visible:ring-white/60">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Cerrar</span>
          </DialogPrimitive.Close>
        </div>

        {failed ? (
          <div role="alert" className="absolute inset-x-0 top-1/2 mx-auto flex max-w-sm -translate-y-1/2 flex-col items-center gap-5 px-6 text-center">
            <p>{failed}</p>
            <p className="text-white/85">También puedes salir de la app y escanearlo con la cámara del celular.</p>
            <Button
              type="button"
              onClick={() => { setFailed(null); setStatus('opening'); setAttempt((n) => n + 1) }}
              className="h-12 bg-white px-6 text-base text-black hover:bg-white/90"
            >
              Intentar de nuevo
            </Button>
          </div>
        ) : (
          <div role="status" className="absolute inset-x-0 bottom-0 flex min-h-28 items-start justify-center gap-2 px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-center font-medium">
            {status === 'opening' && <><Loader2 aria-hidden className="size-5 animate-spin" />Abriendo la cámara…</>}
            {status === 'found' && <><Loader2 aria-hidden className="size-5 animate-spin" />Código leído. Marcando tu asistencia…</>}
            {status === 'reading' && wrong && 'Ese código no es de asistencia. Busca el de la sede.'}
          </div>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}
