'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type CheckListItem = { id: string; title: ReactNode; detail?: ReactNode; aside?: ReactNode }

/** Lista para marcar varias cosas a la vez, con un botón para marcarlas todas. Va dentro de un diálogo. */
export function CheckList({ summary, items, selected, onChange, disabled }: {
  /** Cuántas son: «12 cuotas por cobrar». */
  summary: ReactNode
  items: CheckListItem[]
  selected: ReadonlySet<string>
  onChange: (next: ReadonlySet<string>) => void
  disabled?: boolean
}) {
  const all = items.length > 0 && items.every((item) => selected.has(item.id))

  function toggle(id: string) {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    onChange(next)
  }

  function toggleAll() {
    const next = new Set(selected)
    for (const { id } of items) {
      if (all) next.delete(id)
      else next.add(id)
    }
    onChange(next)
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">{summary}</span>
        {items.length > 0 && (
          <Button type="button" variant="link" size="sm" className="px-0" disabled={disabled} onClick={toggleAll}>
            {all ? 'Quitar todo' : 'Elegir todo'}
          </Button>
        )}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
        {items.map((item) => (
          <li key={item.id} className="border-row not-first:border-t">
            <label className={cn('flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2', selected.has(item.id) ? 'bg-primary-soft' : 'hover:bg-accent')}>
              <input
                type="checkbox"
                checked={selected.has(item.id)}
                disabled={disabled}
                onChange={() => toggle(item.id)}
                className="size-5 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{item.title}</span>
                {item.detail && <span className="block truncate text-muted-foreground">{item.detail}</span>}
              </span>
              {item.aside && <span className="shrink-0 tabular-nums">{item.aside}</span>}
            </label>
          </li>
        ))}
      </ul>
    </>
  )
}
