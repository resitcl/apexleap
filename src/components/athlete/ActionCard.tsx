import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Caja con un dato y, si hay algo que hacer, su botón. Va en rojo solo cuando algo está vencido. */
export function ActionCard({ label, title, detail, action, urgent }: {
  label?: ReactNode
  title: ReactNode
  detail?: ReactNode
  action?: ReactNode
  urgent?: boolean
}) {
  return (
    <section
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border p-4 md:px-5',
        urgent ? 'border-danger/30 bg-danger-soft' : 'bg-card',
      )}
    >
      <div className="min-w-0 flex-1 basis-44">
        {label && <p className="text-muted-foreground">{label}</p>}
        <h2 className={cn('text-base font-semibold break-words', urgent && 'text-danger')}>{title}</h2>
        {detail && <p className={cn('mt-0.5 break-words', !urgent && 'text-muted-foreground')}>{detail}</p>}
      </div>
      {action}
    </section>
  )
}
