import type { ReactNode } from 'react'
import Link from 'next/link'
import { todayYmd } from '@/lib/billing-utils'
import { formatDay } from '@/lib/format'

const ROW = 'flex items-center gap-3 px-4 py-3 md:px-5'
const LINK = `${ROW} outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset`

/** Fila de una lista por fecha, dentro de un `Panel flush`: el día a la izquierda, qué es y un dato breve. */
export function DateRow({ date, title, detail, aside, href }: {
  /** Año, mes y día. Sin fecha, la columna queda con una raya. */
  date: string | null | undefined
  title: ReactNode
  detail?: ReactNode
  aside?: ReactNode
  /** Lleva a otra pantalla. Si es de otro sitio, se abre en otra pestaña. */
  href?: string
}) {
  const body = (
    <>
      <span className="w-13 shrink-0 leading-tight font-medium tabular-nums">
        {date ? (
          <time dateTime={date}>
            {formatDay(date)}
            {date.slice(0, 4) < todayYmd().slice(0, 4) && (
              <span className="block text-xs font-normal text-muted-foreground">{date.slice(0, 4)}</span>
            )}
          </time>
        ) : '—'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{title}</span>
        {detail && <span className="block break-words text-muted-foreground">{detail}</span>}
      </span>
      {aside && <span className="shrink-0 text-right text-muted-foreground tabular-nums">{aside}</span>}
    </>
  )

  return (
    <li className="border-t border-row">
      {!href
        ? <div className={ROW}>{body}</div>
        : href.startsWith('/')
          ? <Link href={href} className={LINK}>{body}</Link>
          : <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{body}</a>}
    </li>
  )
}
