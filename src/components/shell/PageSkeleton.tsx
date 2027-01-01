'use client'

import { usePathname } from 'next/navigation'
import { Page } from '@/components/ui/page-kit'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader, knownHeading } from './PageHeader'
import { useShell } from './shell-context'

/**
 * Se ve apenas se toca un enlace, mientras el servidor arma la página. El título y las pestañas de una sección
 * ya se conocen: van de inmediato, y al llegar el contenido no cambian. Lo demás imita una lista, y solo se
 * asoma si la página tarda.
 */
export function PageSkeleton() {
  const pathname = usePathname()
  const { active, menu } = useShell()
  const ownTitle = knownHeading(pathname)
  // El inicio del portal saluda por el nombre, y eso se sabe recién después de la primera visita.
  const isSection = active?.tab.href.split('?')[0] === pathname && (pathname !== menu.home || menu.id !== 'portal' || !!ownTitle)

  return (
    <Page
      loading
      stage={!isSection && (
        <div aria-busy="true" className="flex h-13 items-center">
          <Skeleton className="h-10 w-52 rounded-xl" />
        </div>
      )}
    >
      {isSection && <PageHeader title={ownTitle} />}
      <div aria-busy="true" className="sheet overflow-hidden">
        <span role="status" className="sr-only">Cargando…</span>
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex h-18 items-center gap-3.5 border-row px-5 not-first:border-t md:h-16 md:px-6">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <Skeleton className="h-4 w-44 max-w-full" />
            <Skeleton className="ml-auto h-4 w-24 max-md:hidden" />
            <Skeleton className="h-6 w-20 rounded-full max-md:ml-auto" />
          </div>
        ))}
      </div>
    </Page>
  )
}

/** Un bloque con título y algunas líneas. */
export function BlockSkeleton({ rows }: { rows: number }) {
  return (
    <div className="sheet space-y-4 p-6">
      <Skeleton className="h-5 w-32" />
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-4 w-full last:w-2/3" />)}
    </div>
  )
}
