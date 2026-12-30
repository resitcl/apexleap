'use client'

import { useEffect, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { EmptyState, Page } from '@/components/ui/page-kit'
import { reportClientError } from '@/lib/client-error-report'
import { PageHeader } from './PageHeader'
import { useShell } from './shell-context'

/** Una pantalla que falla no se lleva el menú: se puede reintentar o seguir por otro lado. */
export function ErrorInApp({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  const { menu } = useShell()
  const [retrying, startRetry] = useTransition()

  useEffect(() => {
    console.error('[panel] error no capturado:', error)
    reportClientError({ boundary: 'dashboard/error', message: error.message, stack: error.stack, digest: error.digest })
  }, [error])

  // Si falló el servidor, no basta con volver a dibujar: hay que pedir la pantalla de nuevo.
  const retry = () => startRetry(() => {
    router.refresh()
    reset()
  })

  return (
    <Page>
      <PageHeader />
      <EmptyState
        title="No pudimos cargar esta página"
        description={menu.id === 'portal' ? 'Vuelve a intentarlo. Si sigue igual, avisa a la administración.' : 'Vuelve a intentarlo. Lo que ya habías guardado sigue ahí.'}
        action={
          <>
            <Button asChild variant="outline" className="max-md:h-11"><Link href={menu.home}>Ir al inicio</Link></Button>
            <Button type="button" onClick={retry} disabled={retrying} className="max-md:h-11">{retrying ? 'Cargando…' : 'Reintentar'}</Button>
          </>
        }
      />
    </Page>
  )
}
