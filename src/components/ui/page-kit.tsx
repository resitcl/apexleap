import { Children, cloneElement, Fragment, isValidElement, ViewTransition, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { Figure } from '@/components/motion/Figure'
import { Glide } from '@/components/motion/Glide'
import { PageHeader } from '@/components/shell/PageHeader'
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

/**
 * Los bloques de una página, aunque vengan agrupados en fragmentos. Cada uno lleva en su `key` la del grupo del que
 * sale: sin eso, dos de grupos distintos serían el mismo para React y al actualizar la página quedarían repetidos.
 */
function blocks(children: ReactNode, group = ''): ReactNode[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return [child]
    const key = `${group}${child.key}`
    return child.type === Fragment ? blocks(child.props.children, key) : [cloneElement(child, { key })]
  })
}

const isStage = (block: ReactNode) => isValidElement(block) && (block.type === PageHeader || block.type === StatStrip)

/**
 * Toda página son dos planos. El encabezado y las cifras con que parte van sobre el color de la academia, y lo que
 * sigue, en la hoja que sube encima. Cada página solo pone sus bloques en orden: aquí se reparten.
 */
export function Page({ children, stage, horizon, className, loading }: {
  children: ReactNode
  /** Otro contenido para la parte alta, debajo del encabezado. */
  stage?: ReactNode
  /** Lo que se asoma detrás de la hoja, a la derecha de las cifras. */
  horizon?: ReactNode
  /** Para la hoja. */
  className?: string
  /** Es la silueta de la carga: llega subiendo, y el contenido la reemplaza en el mismo lugar. */
  loading?: boolean
}) {
  const all = blocks(children)
  const split = all.findIndex((block) => !isStage(block))
  const top = split < 0 ? all : all.slice(0, split)
  const rest = split < 0 ? [] : all.slice(split)

  return (
    // Dos siluetas seguidas son la misma (comparten nombre): se reemplazan sin animar.
    <ViewTransition name={loading ? 'loading' : undefined} enter={loading ? 'page-in' : 'page'} exit="page" share="none" default="none">
      <div data-page className="flex grow flex-col">
        <div className={cn('on-stage', horizon ? 'grid gap-x-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]' : 'flex flex-col gap-7 pb-7 md:pb-9')}>
          {horizon ? (
            <>
              <div className="pb-7 lg:col-span-2 md:pb-10">{top[0]}</div>
              <div className="flex flex-col gap-7 pb-7 md:pb-10">{top.slice(1)}</div>
              <div className="flex flex-col justify-end">{horizon}</div>
            </>
          ) : top}
          {stage}
        </div>
        <div
          data-canvas
          className={cn('relative isolate -mx-(--gutter-x) flex grow flex-col gap-6 px-(--gutter-x) pt-6 pb-[calc(2rem+var(--nav-space))] md:gap-7 md:pt-8', className)}
        >
          {/* Solo su parte alta viaja entre páginas: completa, una lista larga sería una imagen de miles de píxeles. */}
          <span aria-hidden className="absolute inset-x-0 top-[calc(min(100%,100dvh)-2rem)] bottom-0 -z-2 bg-canvas" />
          <ViewTransition name="canvas" share="canvas" enter="none" exit="none" default="none">
            <span aria-hidden className="absolute inset-x-0 top-0 -z-1 h-[min(100%,100dvh)] rounded-t-[1.75rem] bg-canvas md:rounded-tr-none md:rounded-tl-[2.5rem]" />
          </ViewTransition>
          {rest}
        </div>
      </div>
    </ViewTransition>
  )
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
 * Las cifras de la página, escritas sobre el fondo y sin cajas. La primera es la que manda: va enorme, y
 * las demás la acompañan. Acepta `false` para armar la lista con condiciones.
 * Su tamaño sigue el ancho de la franja: así un monto de ocho cifras cabe también en el celular.
 */
export function StatStrip({ stats, label = 'Cifras principales' }: { stats: (Stat | false | null | undefined)[]; label?: string }) {
  const cells = stats.filter((s): s is Stat => !!s)
  return (
    <section aria-label={label} className="@container">
      <div className={cn('grid gap-x-4 gap-y-6 @3xl:flex @3xl:items-baseline @3xl:gap-x-12', cells.length === 3 ? 'grid-cols-2' : 'grid-cols-3')}>
        {cells.map((s, i) => {
          const lead = i === 0
          const body = (
            <>
              <span
                className={cn(
                  'display break-words tabular-nums',
                  lead
                    ? 'whitespace-nowrap text-[clamp(3rem,18cqi,6.25rem)] @3xl:text-[clamp(3.5rem,8.6cqi,6.25rem)] tracking-[-0.035em]'
                    : 'text-[clamp(1.25rem,6.6cqi,2.25rem)]',
                  s.tone && TONE_TEXT[s.tone],
                )}
              >
                {typeof s.value === 'string' || typeof s.value === 'number' ? <Figure text={String(s.value)} /> : s.value}
              </span>
              <span className={cn(lead ? 'mt-2.5 text-base font-medium' : 'mt-1.5 text-xs font-medium @xl:text-sm')}>{s.label}</span>
              {s.hint && <span className={cn('text-muted-foreground', !lead && 'text-xs')}>{s.hint}</span>}
            </>
          )
          const cell = cn('flex min-w-0 flex-col', lead ? cn('col-span-full @3xl:min-w-72', cells.length > 3 ? '@3xl:flex-none' : '@3xl:flex-[1.7]') : '@3xl:flex-1')
          return s.href
            ? <Link key={i} href={s.href} className={cn(cell, 'relative rounded-lg outline-none before:absolute before:-inset-x-3 before:-inset-y-2.5 before:rounded-2xl before:transition-colors before:duration-200 hover:before:bg-accent focus-visible:before:ring-[3px] focus-visible:before:ring-ring/50 *:relative')}>{body}</Link>
            : <div key={i} className={cell}>{body}</div>
        })}
      </div>
    </section>
  )
}

/** Bloque con título. `flush` deja el contenido de borde a borde, para listas y tablas. */
export function Panel({ title, aside, children, flush, open, className }: {
  title: ReactNode
  /** A la derecha del título: un enlace, un botón o un dato. */
  aside?: ReactNode
  children: ReactNode
  flush?: boolean
  /** Lo principal de la página: va directo sobre la hoja, aunque tenga otros bloques al lado. */
  open?: boolean
  className?: string
}) {
  return (
    <section className={cn('sheet overflow-hidden', open && 'sheet-open', className)}>
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-5 pt-3 pb-2 md:px-6">
        <h2 className={cn('min-w-0 flex-1', open ? 'display text-[1.75rem]' : 'text-base font-semibold')}>{title}</h2>
        {aside}
      </div>
      {flush ? children : <div className="px-5 pb-5 md:px-6 md:pb-6">{children}</div>}
    </section>
  )
}

/** Lista que se consulta de vez en cuando: parte cerrada, para no tapar lo de todos los días. */
export function FoldedPanel({ title, count, children }: { title: ReactNode; count: number; children: ReactNode }) {
  return (
    <details className="group sheet overflow-hidden">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-2.5 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-6 [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 flex-1 text-base font-semibold">
          {title} <span className="font-normal text-subtle-foreground tabular-nums">{count}</span>
        </h2>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform duration-300 ease-fluid group-open:rotate-180" />
      </summary>
      {children}
    </details>
  )
}

/** Lista con borde propio. Dentro de un `Panel flush` se usa sin ella: basta `<ul>` con `rowClass`. */
export function RowList({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn('sheet overflow-hidden', className)}>{children}</ul>
}

/** Cada fila de una lista. En un `Panel flush` agregar `border-t`, para separar la primera del título. */
export const rowClass = 'flex flex-wrap items-center gap-x-4 gap-y-2 border-row px-5 py-3 not-first:border-t md:px-6'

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
    <div role="img" aria-label={label} className={cn('h-2 overflow-hidden rounded-full bg-foreground/10', className)}>
      <div className={cn('h-full grow-x rounded-full transition-[width] duration-700 ease-fluid', tone ? fill[tone] : 'bg-primary')} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

/** Aviso dentro de la página: qué pasa y, si corresponde, un botón para resolverlo. */
export function Callout({ tone = 'warning', children, action, className }: { tone?: Tone; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-5 py-3.5 md:px-6', TONE_SOFT[tone], className)}>
      <div className="min-w-0 flex-1 basis-56">{children}</div>
      {action}
    </div>
  )
}

/** Lo que se ve cuando todavía no hay nada, con el primer paso a mano. */
export function EmptyState({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('sheet flex flex-col items-center px-6 py-16 text-center', className)}>
      <h2 className="text-base font-semibold">{title}</h2>
      {description && <p className="mt-1 max-w-md text-muted-foreground">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

/** Aspecto de un filtro, para los que son botones. Los que son enlaces usan `FilterLink`. */
export const chipClass = (active: boolean) => cn(
  'relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9',
  active
    ? 'bg-primary text-primary-foreground in-data-glide:bg-transparent'
    : 'text-muted-foreground hover:text-foreground',
)

/** Lo elegido es siempre lo mismo: una pieza del color de la academia que se desliza debajo. */
const CHOSEN = 'bg-primary'

/** Fila de filtros. En celular se desplaza de lado, para no ocupar media pantalla. */
export function FilterRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('relative flex items-center gap-0.5 max-md:-mx-5 max-md:overflow-x-auto max-md:px-5 max-md:py-1 max-md:[scrollbar-width:none] md:flex-wrap max-md:[&::-webkit-scrollbar]:hidden', className)}
    >
      <Glide id={label} className={cn('rounded-full', CHOSEN)} />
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
    <nav aria-label={label} className="relative grid auto-cols-fr grid-flow-col gap-1 rounded-full bg-foreground/6 p-1 max-md:w-full">
      <Glide id={label} className={cn('rounded-full', CHOSEN)} />
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? 'true' : undefined}
          className={cn(
            'relative flex h-10 items-center justify-center rounded-full px-4 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8',
            item.active ? 'bg-primary text-primary-foreground in-data-glide:bg-transparent' : 'text-muted-foreground hover:text-foreground',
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
