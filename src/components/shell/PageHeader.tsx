'use client'

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronLeft, ChevronRight, MessageCircle, Search } from 'lucide-react'
import { Glide } from '@/components/motion/Glide'
import { Button } from '@/components/ui/button'
import type { NavTab } from '@/lib/navigation'
import { cn } from '@/lib/utils'
import { AccountMenu } from './AccountMenu'
import { MoreActions } from './MoreActions'
import { NoticesMenu } from './NoticesMenu'
import { RefreshButton } from './RefreshButton'
import { useShell } from './shell-context'

type Props = {
  /** Sin título usa el de la sección del menú: así una pantalla se llama igual en todas partes. */
  title?: ReactNode
  description?: ReactNode
  /** Pantalla de detalle: de dónde viene. Reemplaza a las pestañas de la sección. */
  back?: { href: string; /** Si falta, usa el nombre de la sección. */ label?: string }
  /** Nombre corto para el final de la ruta, si el título es largo o no es texto. */
  current?: ReactNode
  /** A la izquierda del título, por ejemplo una foto. */
  lead?: ReactNode
  /** Estado junto al título. */
  status?: ReactNode
  /** Botones a la vista. La acción principal va una sola vez, y al final. */
  actions?: ReactNode
  /** El resto de las acciones, dentro de «Más». */
  more?: ReactNode
  /**
   * En celular los botones quedan solo con su ícono, porque comparten fila con el título. Con `full`
   * bajan a una fila propia con su texto: para acciones que un ícono no explica.
   */
  mobileActions?: 'icons' | 'full'
  /** Pestañas propias de la pantalla, en vez de las de la sección. */
  tabs?: ReactNode
}

/** Los títulos propios de las páginas ya visitadas: su carga los muestra de inmediato. */
const headings = new Map<string, string>()

export const knownHeading = (path: string) => headings.get(path)

/** Encabezado de todas las pantallas del panel y del portal. */
export function PageHeader({ title, description, back, current, lead, status, actions, more, mobileActions = 'icons', tabs }: Props) {
  const { active, menu, isClub, hasAssistant, openSearch, openAssistant } = useShell()
  const section = active?.section
  const isHome = section?.id === 'home'
  const heading = title ?? section?.label
  const pathname = usePathname()

  useEffect(() => {
    if (typeof title === 'string') headings.set(pathname, title)
  }, [pathname, title])

  const sectionTabs = !back && !tabs && section && section.tabs.length > 1 ? section.tabs : null
  const icons = mobileActions === 'icons' && !back

  const buttons = (actions || more) && (
    <div
      data-slot="page-actions"
      className={cn(
        'flex items-center gap-2',
        !back && 'max-md:installed:gap-1.5',
        icons
          ? 'max-md:[&_[data-slot=button]]:size-11 max-md:[&_[data-slot=button]]:gap-0 max-md:[&_[data-slot=button]]:p-0 max-md:[&_[data-slot=button]]:text-[0px] max-md:[&_[data-slot=button]_svg]:size-5'
          : 'max-md:w-full max-md:flex-wrap max-md:[&_[data-slot=button]]:h-11 max-md:[&>*]:flex-1 max-md:[&>*>[data-slot=button]]:w-full',
      )}
    >
      {more && <MoreActions className={icons ? undefined : 'max-md:order-last max-md:!flex-none'}>{more}</MoreActions>}
      {actions}
    </div>
  )

  return (
    <header className="flex flex-col gap-3">
      {back && (
        <nav aria-label="Ruta" className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <Link href={back.href} className="flex shrink-0 items-center gap-1 rounded-md outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:min-h-11">
            <ChevronLeft aria-hidden className="size-4 md:hidden" />
            {back.label ?? section?.label}
          </Link>
          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-subtle-foreground max-md:hidden" />
          <span aria-current="page" className="truncate text-subtle-foreground max-md:hidden">{current ?? title}</span>
          <RefreshButton className="ml-auto" />
        </nav>
      )}

      <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-3', !back && 'max-md:installed:gap-x-1.5')}>
        {lead}
        <div className="min-w-0 flex-1 max-md:basis-1/3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* Instalada hay un botón más en la fila: el título se ajusta para no partirse, hasta en 360 px. */}
            <h1 className={cn('min-w-0 display pb-0.5 text-[2.5rem] text-foreground max-md:break-words md:text-[3.25rem]', !back && 'max-md:installed:text-[clamp(2.125rem,9.4vw,2.5rem)]')}>{heading}</h1>
            {status}
          </div>
          {description && <div data-slot="page-description" className="text-muted-foreground">{description}</div>}
        </div>
        {!back && (
          <div className="flex items-center gap-2 max-md:installed:gap-1.5 md:hidden md:installed:flex">
            <RefreshButton />
            <div className="contents md:hidden">
              {isClub && (
                <Button type="button" variant="outline" size="icon" aria-label="Buscar" onClick={openSearch} className="size-11 [&_svg]:size-5">
                  <Search />
                </Button>
              )}
              {isClub && isHome && <NoticesMenu className="size-11 rounded-full bg-card text-foreground [&_svg]:size-5" />}
              {/* En el club, el asistente está en la hoja «Más». La administración general no la necesita. */}
              {hasAssistant && !isClub && (
                <Button type="button" variant="outline" size="icon" aria-label="Asistente" onClick={openAssistant} className="size-11 [&_svg]:size-5">
                  <MessageCircle />
                </Button>
              )}
              {!isClub && <AccountMenu compact />}
            </div>
          </div>
        )}
        {buttons}
      </div>

      {sectionTabs && <TabBar label={section!.label} tabs={sectionTabs} current={active!.tab.href} key={menu.id + section!.id} />}
      {tabs}
    </header>
  )
}

const TAB = 'flex shrink-0 items-center gap-1.5 border-b-[2.5px] pt-2 pb-2 outline-none transition-colors duration-200 focus-visible:rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:min-h-11'

/** Pestañas subrayadas. En celular se desplazan de lado y dejan la actual a la vista. */
export function TabBar({ label, tabs, current }: { label: string; tabs: NavTab[]; current: string }) {
  const currentRef = useRef<HTMLAnchorElement>(null)

  // Antes de pintar: en celular las pestañas no deben aparecer corridas y acomodarse después.
  useLayoutEffect(() => {
    const tab = currentRef.current
    const list = tab?.parentElement
    if (tab && list) list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2
  }, [current])

  return (
    <nav aria-label={`Secciones de ${label}`} className="relative flex gap-6 overflow-x-auto [scrollbar-width:none] max-md:-mx-5 max-md:px-5 [&::-webkit-scrollbar]:hidden">
      <Glide id="tabs" className="z-1 border-b-[2.5px] border-primary" />
      {tabs.map((tab) => {
        const isCurrent = tab.href === current
        return (
          <Link
            key={tab.href}
            ref={isCurrent ? currentRef : undefined}
            href={tab.href}
            aria-current={isCurrent ? 'page' : undefined}
            className={cn(TAB, isCurrent ? 'border-primary font-semibold text-foreground in-data-glide:border-transparent' : 'border-transparent font-medium text-muted-foreground hover:text-foreground')}
          >
            {tab.label}
            {!!tab.count && (
              <span title={`${tab.count} ${tab.countLabel}`} className="font-normal text-subtle-foreground tabular-nums">
                {tab.count}<span className="sr-only"> {tab.countLabel}</span>
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
