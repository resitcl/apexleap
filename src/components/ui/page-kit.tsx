import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Piezas con las que se arma toda página del panel y del portal, debajo de `PageHeader`.
 * Sirven en el servidor y en el navegador: ninguna guarda estado.
 */

export type Tone = 'success' | 'warning' | 'danger' | 'info'

const TONE_TEXT: Record<Tone, string> = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-info' }
const TONE_SOFT: Record<Tone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
}

/** Una sola separación entre los bloques de la página. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-6', className)}>{children}</div>
}

export type Stat = {
  label: ReactNode
  value: ReactNode
  /** Qué incluye la cifra o contra qué se compara. */
  hint?: ReactNode
  /** Solo si la cifra pide atención. Lo normal va sin color. */
  tone?: Tone
  href?: string
}

/**
 * Las cifras de la página, en una franja. Acepta `false` para armar la lista con condiciones.
 * En celular su tamaño sigue el ancho de la franja: así un monto de ocho cifras cabe en media pantalla.
 */
export function StatStrip({ stats, label = 'Cifras principales' }: { stats: (Stat | false | null | undefined)[]; label?: string }) {
  const cells = stats.filter((s): s is Stat => !!s)
  return (
    <section aria-label={label} className="@container grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
      {cells.map((s, i) => {
        const body = (
          <>
            <span className="text-muted-foreground">{s.label}</span>
            <span className={cn('text-2xl font-semibold tracking-[-0.01em] break-words tabular-nums max-md:text-[clamp(1.125rem,5.9cqi,1.5rem)] max-md:leading-8', s.tone && TONE_TEXT[s.tone])}>{s.value}</span>
            {s.hint && <span className="text-xs text-subtle-foreground">{s.hint}</span>}
          </>
        )
        const cell = 'flex flex-col gap-0.5 bg-card px-4 py-3.5 max-md:last:odd:col-span-2 md:px-5 md:py-4'
        return s.href
          ? <Link key={i} href={s.href} className={cn(cell, 'outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset')}>{body}</Link>
          : <div key={i} className={cell}>{body}</div>
      })}
    </section>
  )
}

/** Bloque con título. `flush` deja el contenido de borde a borde, para listas y tablas. */
export function Panel({ title, aside, children, flush, className }: {
  title: ReactNode
  /** A la derecha del título: un enlace, un botón o un dato. */
  aside?: ReactNode
  children: ReactNode
  flush?: boolean
  className?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card', className)}>
      <div className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 md:px-5">
        <h2 className="min-w-0 flex-1 text-base font-semibold">{title}</h2>
        {aside}
      </div>
      {flush ? children : <div className="px-4 pb-4 md:px-5 md:pb-5">{children}</div>}
    </section>
  )
}

/** Lista que se consulta de vez en cuando: parte cerrada, para no tapar lo de todos los días. */
export function FoldedPanel({ title, count, children }: { title: ReactNode; count: number; children: ReactNode }) {
  return (
    <details className="group overflow-hidden rounded-xl border bg-card">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 px-4 py-2.5 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5 [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 flex-1 text-base font-semibold">
          {title} <span className="font-normal text-subtle-foreground tabular-nums">{count}</span>
        </h2>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      {children}
    </details>
  )
}

/** Lista con borde propio. Dentro de un `Panel flush` se usa sin ella: basta `<ul>` con `rowClass`. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn('overflow-hidden rounded-xl border bg-card', className)}>{children}</ul>
}

/** Cada fila de una lista. En un `Panel flush` agregar `border-t`, para separar la primera del título. */
export const rowClass = 'flex flex-wrap items-center gap-x-4 gap-y-2 border-row px-4 py-2.5 not-first:border-t md:px-5'

/** Pares de dato y valor, alineados a los lados. */
export function DataList({ items, className }: { items: ({ label: ReactNode; value: ReactNode } | false | null | undefined)[]; className?: string }) {
  return (
    <dl className={cn('space-y-2.5', className)}>
      {items.map((item, i) => item && (
        <div key={i} className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="max-w-3/4 text-right font-medium break-words tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Barra de avance. `label` dice en palabras lo que muestra. */
export function Meter({ value, label, tone, className }: { value: number; label: string; tone?: Tone; className?: string }) {
  const fill = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', info: 'bg-info' }
  return (
    <div role="img" aria-label={label} className={cn('h-2 overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full rounded-full', tone ? fill[tone] : 'bg-primary')} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

/** Aviso dentro de la página: qué pasa y, si corresponde, un botón para resolverlo. */
export function Callout({ tone = 'warning', children, action, className }: { tone?: Tone; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 md:px-5', TONE_SOFT[tone], className)}>
      <div className="min-w-0 flex-1 basis-56">{children}</div>
      {action}
    </div>
  )
}

/** Lo que se ve cuando todavía no hay nada, con el primer paso a mano. */
export function EmptyState({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center rounded-xl border px-6 py-14 text-center', className)}>
      <h2 className="text-base font-semibold">{title}</h2>
      {description && <p className="mt-1 max-w-md text-muted-foreground">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

/** Aspecto de un filtro, para los que son botones. Los que son enlaces usan `FilterLink`. */
export const chipClass = (active: boolean) => cn(
  'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8 md:px-2.5',
  active ? 'border-primary bg-primary-soft text-primary' : 'bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
)

/** Fila de filtros. En celular se desplaza de lado, para no ocupar media pantalla. */
export function FilterRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex items-center gap-2 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] md:flex-wrap max-md:[&::-webkit-scrollbar]:hidden', className)}
    >
      {children}
    </div>
  )
}

export function FilterLink({ href, active, count, children }: { href: string; active: boolean; count?: number; children: ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={active ? 'true' : undefined} className={chipClass(active)}>
      {children}
      {count !== undefined && <span className={cn('font-normal tabular-nums', !active && 'text-subtle-foreground')}>{count}</span>}
    </Link>
  )
}

/** Dos o tres formas de ver la misma página. Para cambiar de página están las pestañas de `PageHeader`. */
export function Segmented({ label, items }: { label: string; items: { label: ReactNode; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1 max-md:w-full">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? 'true' : undefined}
          className={cn(
            'flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-7',
            item.active ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}

/** Pie de una lista larga. No se muestra si todo cabe en una página. */
/** La página pedida en la dirección, sin pasarse de la última: la lista pudo achicarse. */
export function pageWithin(asked: string | number | undefined, total: number, pageSize: number) {
  return Math.min(Math.max(1, Math.floor(Number(asked) || 1)), Math.max(1, Math.ceil(total / pageSize)))
}

export function Pagination({ page, pageSize, total, href, noun }: {
  page: number
  pageSize: number
  total: number
  href: (page: number) => string
  /** Qué se está contando, en plural: «alumnos», «pagos». */
  noun: string
}) {
  if (total <= pageSize) return null
  const step = (to: number, label: string, enabled: boolean) => (
    <Button asChild={enabled} variant="outline" size="sm" disabled={!enabled} className="max-md:h-11">
      {enabled ? <Link href={href(to)}>{label}</Link> : label}
    </Button>
  )
  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center gap-2">
      <p className="flex-1 text-muted-foreground tabular-nums">
        {(page - 1) * pageSize + 1} a {Math.min(page * pageSize, total)} de {total.toLocaleString('es-CL')} {noun}
      </p>
      {step(page - 1, 'Anterior', page > 1)}
      {step(page + 1, 'Siguiente', page * pageSize < total)}
    </nav>
  )
}
