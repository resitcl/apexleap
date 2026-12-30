'use client'

import { useEffect, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { reportClientError } from '@/lib/client-error-report'

/**
 * Lo que se ve si falla una página fuera del panel (el panel tiene la suya, con el menú). También avisa a
 * /api/client-errors: sin esto Next muestra «Application error…» y no queda pista de qué pasó.
 */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  const [retrying, startRetry] = useTransition()

  useEffect(() => {
    console.error('[app] error no capturado:', error)
    reportClientError({ boundary: 'app/error', message: error.message, stack: error.stack, digest: error.digest })
  }, [error])

  const retry = () => startRetry(() => {
    router.refresh()
    reset()
  })

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center text-sm">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">No pudimos cargar esta página</h1>
      <p className="max-w-sm text-muted-foreground">Vuelve a intentarlo. Si sigue igual, espera unos minutos.</p>
      <Button type="button" onClick={retry} disabled={retrying} className="mt-4 max-md:h-11">{retrying ? 'Cargando…' : 'Reintentar'}</Button>
    </main>
  )
}
