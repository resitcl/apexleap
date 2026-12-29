import { Skeleton } from '@/components/ui/skeleton'

/**
 * Se ve apenas se toca un enlace, mientras el servidor arma la página. Imita la forma común de las
 * pantallas (título, cifras, lista) para que el contenido no salte al llegar.
 */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span role="status" className="sr-only">Cargando…</span>

      <div className="flex h-11 items-center justify-between gap-4 md:h-9">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-9 w-32 rounded-lg max-md:hidden" />
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2 bg-background px-5 py-4">
            <Skeleton className="h-4 w-20 max-w-full" />
            <Skeleton className="h-7 w-24 max-w-full" />
          </div>
        ))}
      </div>

      <div>
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex h-16 items-center gap-3 border-b border-row md:h-12">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <Skeleton className="h-4 w-44 max-w-full" />
            <Skeleton className="ml-auto h-4 w-24 max-md:hidden" />
            <Skeleton className="h-6 w-20 max-md:ml-auto" />
          </div>
        ))}
      </div>
    </div>
  )
}
