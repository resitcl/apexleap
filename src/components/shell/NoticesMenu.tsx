'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Bell, X } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useShell, type Notice } from './shell-context'

const STORAGE_KEY = 'apexleap-dismissed-notifications'
/** Con la cuenta en la clave, un aviso descartado vuelve a aparecer si cambia la cantidad. */
const keyOf = (n: Notice) => `${n.id}-${n.count}`

/** Lo descartado vive en el navegador. Los avisos de la página y del menú leen lo mismo. */
const listeners = new Set<() => void>()
let memory = '[]'
const read = () => {
  // Sin almacenamiento (navegación privada), los avisos vuelven en la próxima visita.
  try { return localStorage.getItem(STORAGE_KEY) ?? '[]' } catch { return memory }
}
const write = (keys: string[]) => {
  memory = JSON.stringify(keys)
  try { localStorage.setItem(STORAGE_KEY, memory) } catch { /* queda en memoria */ }
  listeners.forEach((notify) => notify())
}
const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
const parse = (stored: string): string[] => {
  try { return JSON.parse(stored) } catch { return [] }
}

/** Avisos pendientes del club. El punto rojo aparece solo si queda alguno sin descartar. */
export function NoticesMenu({ className }: { className?: string }) {
  const { notices } = useShell()
  const [open, setOpen] = useState(false)
  const dismissed = parse(useSyncExternalStore(subscribe, read, () => '[]'))
  const pending = notices.filter((n) => n.count > 0 && !dismissed.includes(keyOf(n)))
  const dismiss = (items: Notice[]) => write([...new Set([...dismissed, ...items.map(keyOf)])])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={pending.length ? `Avisos, ${pending.length} sin leer` : 'Avisos'}
        className={cn(
          'relative grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:bg-sidebar-accent',
          className,
        )}
      >
        <Bell aria-hidden strokeWidth={1.75} className="size-[18px]" />
        {pending.length > 0 && (
          <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full border border-sidebar bg-[#d92d20] dark:bg-[#ff6b5e]" />
        )}
      </PopoverTrigger>
      <PopoverContent>
        <div className="flex h-11 items-center justify-between gap-4 px-4">
          <p className="font-semibold">Avisos</p>
          {pending.length > 0 && (
            <button type="button" onClick={() => dismiss(pending)} className="text-muted-foreground hover:text-foreground">
              Descartar todos
            </button>
          )}
        </div>
        {pending.length === 0 ? (
          <p className="border-t border-row px-4 py-5 text-muted-foreground">No hay nada pendiente.</p>
        ) : (
          <ul className="max-h-[60dvh] overflow-y-auto">
            {pending.map((notice) => (
              <li key={notice.id} className="flex items-start gap-1 border-t border-row pr-2 transition-colors hover:bg-muted/60">
                <Link href={notice.href} onClick={() => setOpen(false)} className="min-w-0 flex-1 py-3 pl-4">
                  <span className="block font-medium">{notice.title}</span>
                  <span className="block text-muted-foreground">{notice.description}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => dismiss([notice])}
                  aria-label={`Descartar «${notice.title}»`}
                  className="mt-2 grid size-8 shrink-0 place-items-center rounded-lg text-subtle-foreground hover:bg-accent hover:text-foreground"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
