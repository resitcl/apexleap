'use client'

import type { ReactNode } from 'react'
import { AccountMenu } from '@/components/shell/AccountMenu'
import { ClubMark } from '@/components/shell/ClubMark'
import { Meter } from '@/components/ui/page-kit'
import { cn } from '@/lib/utils'

/** Al abrir cada paso, el lector de pantalla y el teclado parten del título y no del menú tapado. */
const focusOnMount = (el: HTMLElement | null) => el?.focus({ preventScroll: true })

/**
 * Pantalla completa para lo que va antes del portal: inscripción, esperas y recorrido. Tapa el menú a
 * propósito, porque todavía no hay a dónde ir, pero deja la cuenta a mano para poder cerrar sesión.
 */
export function WelcomeScreen({ club, step, title, description, children, wide }: {
  club: { name: string; logo_url: string | null }
  /** En cuál paso va y cuántos son. */
  step?: { current: number; total: number }
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Deja más ancho para comparar opciones lado a lado. */
  wide?: boolean
}) {
  const progress = step && `Paso ${step.current} de ${step.total}`

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <header className="border-b px-4 pt-[env(safe-area-inset-top)] md:px-6">
        <div className="flex h-14 items-center gap-2.5">
          <ClubMark name={club.name} logoUrl={club.logo_url} />
          <p className="min-w-0 flex-1 truncate font-semibold">{club.name}</p>
          <AccountMenu compact />
        </div>
      </header>

      {/* Con `key`, cada paso parte desde arriba en vez de quedar a la altura del botón recién tocado. */}
      <div key={step?.current} className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-6">
        <div className={cn('mx-auto flex flex-col gap-6 pt-6 pb-10 md:pt-12', wide ? 'max-w-4xl' : 'max-w-lg')}>
          <div>
            {step && (
              <div className="mb-4 flex items-center gap-3">
                <Meter value={(step.current / step.total) * 100} label={progress!} className="h-1.5 flex-1" />
                <span aria-hidden className="text-xs text-muted-foreground tabular-nums">{progress}</span>
              </div>
            )}
            <h1 ref={focusOnMount} tabIndex={-1} className="text-2xl font-semibold tracking-[-0.01em] outline-none">{title}</h1>
            {description && <p className="mt-1 text-muted-foreground">{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

/** Qué está pasando y qué sigue, en las pantallas de espera. */
export function WelcomeNotes({ items }: { items: { title: ReactNode; text: ReactNode }[] }) {
  return (
    <ul className="overflow-hidden rounded-xl border bg-card">
      {items.map((item, i) => (
        <li key={i} className="border-row px-4 py-3.5 not-first:border-t md:px-5">
          <p className="font-medium">{item.title}</p>
          <p className="mt-0.5 text-muted-foreground">{item.text}</p>
        </li>
      ))}
    </ul>
  )
}
