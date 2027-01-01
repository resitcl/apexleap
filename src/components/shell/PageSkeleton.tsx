import { Page } from '@/components/ui/page-kit'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Se ve apenas se toca un enlace, mientras el servidor arma la página. Imita la forma común de las
 * pantallas (título, cifras, lista) para que el contenido no salte al llegar.
 */
export function PageSkeleton() {
  return (
    <Page loading>
      <div aria-busy="true" className="contents">
        <span role="status" className="sr-only">Cargando…</span>

        <div className="flex h-11 items-center justify-between gap-4 md:h-10">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-10 w-36 rounded-xl max-md:hidden" />
        </div>

        <div className="space-y-3">
          <Skeleton className="h-12 w-64 max-w-full rounded-xl" />
          <Skeleton className="h-4 w-36" />
        </div>

        <div className="sheet overflow-hidden">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex h-18 items-center gap-3.5 border-row px-5 not-first:border-t md:h-16 md:px-6">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <Skeleton className="h-4 w-44 max-w-full" />
              <Skeleton className="ml-auto h-4 w-24 max-md:hidden" />
              <Skeleton className="h-6 w-20 rounded-full max-md:ml-auto" />
            </div>
          ))}
        </div>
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
