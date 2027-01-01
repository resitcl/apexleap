'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { findActive, isPortalPath } from '@/lib/navigation'
import { AssistantPanel } from './AssistantPanel'
import { BottomNav } from './BottomNav'
import { GlobalSearch } from './GlobalSearch'
import { NavigationProgress } from './NavigationProgress'
import { ShellContext, type ShellData } from './shell-context'
import { Sidebar } from './Sidebar'

/**
 * Armazón del panel y del portal: menú lateral en computador, barra inferior en celular y el
 * contenido al medio. Quien administra y además tiene ficha recibe los dos menús, y la ruta dice cuál.
 */
export function AppShell({ data, children }: { data: ShellData; children: ReactNode }) {
  const pathname = usePathname()
  const tabParam = useSearchParams().get('tab')
  const [searchOpen, setSearchOpen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)

  const { club, portal } = data.menus
  const inPortal = !club || (isPortalPath(pathname) && !!portal)
  const menu = (inPortal ? portal : club)!
  const otherMenu = inPortal ? club : portal
  const isClub = menu.id === 'club'
  const hasAssistant = menu.id !== 'portal'

  const openSearch = useCallback(() => setSearchOpen(true), [])
  const openAssistant = useCallback(() => setAssistantOpen(true), [])

  const value = useMemo(
    () => ({
      ...data,
      menu,
      otherMenu,
      role: menu.id === 'portal' ? data.roles.portal : data.roles.club,
      active: findActive(menu, pathname, tabParam),
      isClub,
      hasAssistant,
      openSearch,
      openAssistant,
    }),
    [data, menu, otherMenu, isClub, hasAssistant, pathname, tabParam, openSearch, openAssistant],
  )

  useEffect(() => {
    if (!isClub) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      e.preventDefault()
      setSearchOpen((open) => !open)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isClub])

  return (
    <ShellContext value={value}>
      <NavigationProgress />
      {/* `dvh` y no `vh`: en celular `100vh` cuenta la barra del navegador como si estuviera oculta, y
          el menú inferior quedaba fuera de la pantalla. */}
      <div className="relative flex h-dvh overflow-hidden overscroll-none [--nav-space:0px] max-md:[--nav-space:calc(5.25rem+env(safe-area-inset-bottom))] bg-background text-sm text-foreground">
        <a
          href="#contenido"
          className="sr-only z-[70] rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Instalada en el celular, la app llega hasta el borde: esto la separa de la hora y la batería. */}
          <div aria-hidden className="h-[env(safe-area-inset-top)] shrink-0" />
          {/* Sin `overflow-x-hidden`, un hijo un píxel más ancho vuelve arrastrable toda la página: con el
              eje Y en `auto`, el X en `visible` también pasa a `auto`. Lo que sí se desplaza de lado
              (tablas, filtros) tiene su propio contenedor.
              `relative` deja adentro lo que va oculto a la vista (la casilla de un interruptor, un texto
              para lector de pantalla): sin él estiraba la página y corría el menú al llegar abajo. */}
          <main
            id="contenido"
            tabIndex={-1}
            className="relative flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-3.5 pb-[calc(2rem+var(--nav-space))] outline-none md:px-9 md:pt-8 max-lg:md:px-6"
          >
            {children}
          </main>
          <BottomNav />
        </div>
      </div>
      {isClub && <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />}
      {hasAssistant && <AssistantPanel open={assistantOpen} onOpenChange={setAssistantOpen} />}
    </ShellContext>
  )
}
