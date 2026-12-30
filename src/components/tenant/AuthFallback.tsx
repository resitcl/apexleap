'use client'

import { useEffect, useState } from 'react'
import { useClerk } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

const FRAME = 'w-full max-w-[25rem] rounded-xl border'
const PATIENCE_MS = 15_000

/** Clerk no cargó, o lleva demasiado: no siempre avisa que falló. Si termina de cargar después, deja de ser cierto. */
export function useClerkFailed(): boolean {
  const { status } = useClerk()
  const [late, setLate] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), PATIENCE_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return status === 'error' || (status === 'loading' && late)
}

/** Ocupa el lugar del formulario de Clerk mientras carga y, si no llega a cargar, dice qué hacer. */
export function AuthFallback() {
  const failed = useClerkFailed()

  if (failed) {
    return (
      <div role="alert" className={`${FRAME} p-8 text-center text-sm`}>
        <p className="font-medium">No se pudo cargar el formulario</p>
        <p className="mt-1 text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
        <Button type="button" className="mt-5" onClick={() => window.location.reload()}>Reintentar</Button>
      </div>
    )
  }

  return (
    <div role="status" className={FRAME}>
      <span className="sr-only">Cargando…</span>
      <div className="flex flex-col items-center gap-3 px-10 pt-9 pb-8">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3.5 w-52 max-w-full" />
        <Skeleton className="mt-6 h-11 w-full" />
        <Skeleton className="mt-6 h-3.5 w-14 self-start" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="mt-4 h-11 w-full" />
        <Skeleton className="mt-8 h-3.5 w-48 max-w-full" />
      </div>
      <div className="h-14 border-t" />
    </div>
  )
}
