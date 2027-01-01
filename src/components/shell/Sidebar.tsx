'use client'

import type { ReactNode } from 'react'
import Link, { useLinkStatus } from 'next/link'
import { Loader2, MessageCircle, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { Glide } from '@/components/motion/Glide'
import { Tooltip } from '@/components/ui/tooltip'
import type { NavSection } from '@/lib/navigation'
import { cn } from '@/lib/utils'
import { AccountMenu } from './AccountMenu'
import { ClubMark } from './ClubMark'
import { NavIcon } from './nav-icons'
import { NoticesMenu } from './NoticesMenu'
import { useShell } from './shell-context'

const FOCUS = 'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
// Replegado mide justo 48 px de ancho: el ícono queda al centro sin moverse de su lugar.
const ITEM = `relative flex h-11 w-full items-center gap-3 overflow-hidden rounded-full px-3.5 text-left whitespace-nowrap transition-colors duration-200 ${FOCUS}`
const IDLE = 'font-medium text-muted-foreground hover:bg-accent hover:text-foreground'
/** Un texto que se desvanece al replegar el menú. */
const LABEL = 'transition-opacity duration-200 in-data-mini:opacity-0'

/** Menú de computador y tablet, sobre el color de la academia. En celular lo reemplaza la barra inferior (`BottomNav`). */
export function Sidebar() {
  const { menu, club, isClub, hasAssistant, mini, toggleMini, openSearch, openAssistant } = useShell()
  const main = menu.sections.filter((s) => !s.footer)
  const footer = menu.sections.filter((s) => s.footer)
  const toggleLabel = mini ? 'Desplegar menú' : 'Replegar menú'

  return (
    <aside
      data-mini={mini || undefined}
      className="on-stage hidden w-61 shrink-0 flex-col overflow-hidden transition-[width] duration-[420ms] ease-fluid data-mini:w-19 md:flex"
    >
      <div className="relative h-20 shrink-0 transition-[height] duration-[420ms] ease-fluid in-data-mini:h-31">
        <Link href={menu.home} aria-label={club.name} className={cn('absolute top-5 left-5 flex w-43 items-center gap-3 rounded-xl in-data-mini:w-9', FOCUS)}>
          <ClubMark name={club.name} logoUrl={club.logoUrl} size="menu" />
          <span className={cn('line-clamp-2 leading-[1.15] font-semibold text-foreground', LABEL)}>{club.name}</span>
        </Link>
        <Tooltip label={toggleLabel} off={!mini}>
          <button
            type="button"
            onClick={toggleMini}
            aria-label={toggleLabel}
            aria-expanded={!mini}
            aria-keyshortcuts="Meta+B Control+B"
            className={cn('absolute top-[1.125rem] right-3 grid size-10 place-items-center rounded-full text-muted-foreground transition-[top,right,color,background-color] duration-[420ms] ease-fluid hover:bg-accent hover:text-foreground in-data-mini:top-[4.75rem] in-data-mini:right-[1.125rem]', FOCUS)}
          >
            {mini ? <PanelLeftOpen aria-hidden strokeWidth={1.75} className="size-5" /> : <PanelLeftClose aria-hidden strokeWidth={1.75} className="size-5" />}
          </button>
        </Tooltip>
      </div>

      {isClub && (
        <div className="flex shrink-0 items-center gap-1 px-3.5 pb-3 in-data-mini:flex-col">
          <Tooltip label="Buscar" off={!mini}>
            <button
              type="button"
              onClick={openSearch}
              aria-label="Buscar"
              className={cn('flex h-11 min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-full bg-card px-3.5 whitespace-nowrap text-muted-foreground transition-colors duration-200 hover:text-foreground in-data-mini:w-12 in-data-mini:flex-none', FOCUS)}
            >
              <Search aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
              <span className={cn('flex-1 text-left', LABEL)}>Buscar</span>
              <kbd aria-hidden className={cn('font-sans text-xs', LABEL)}>⌘K</kbd>
            </button>
          </Tooltip>
          <NoticesMenu className="size-11 rounded-full [&_svg]:size-5" />
        </div>
      )}

      <nav aria-label="Menú principal" className="flex-1 overflow-x-hidden overflow-y-auto px-3.5 [scrollbar-width:none]">
        <ul className="relative space-y-0.5">
          <Glide id={`menu-${menu.id}`} className="rounded-full bg-primary" />
          {main.map((section) => <SidebarLink key={section.id} section={section} />)}
        </ul>
      </nav>

      <div className="space-y-0.5 px-3.5 pt-3 pb-2.5">
        {hasAssistant && (
          <Tooltip label="Asistente" off={!mini}>
            <button type="button" onClick={openAssistant} className={cn(ITEM, IDLE)}>
              <MessageCircle aria-hidden strokeWidth={1.75} className="size-5 shrink-0" />
              <span className={LABEL}>Asistente</span>
            </button>
          </Tooltip>
        )}
        {footer.length > 0 && (
          <ul className="space-y-0.5">
            {footer.map((section) => <SidebarLink key={section.id} section={section} />)}
          </ul>
        )}
      </div>

      <div className="px-3.5 pb-3.5">
        <AccountMenu />
      </div>
    </aside>
  )
}

function SidebarLink({ section }: { section: NavSection }) {
  const { active, mini } = useShell()
  const isActive = active?.section.id === section.id

  return (
    <li>
      <Tooltip label={section.label} off={!mini}>
        <Link
          href={section.tabs[0].href}
          aria-current={isActive ? 'page' : undefined}
          className={cn(ITEM, isActive ? 'bg-primary font-semibold text-primary-foreground in-data-glide:bg-transparent' : IDLE)}
        >
          <NavIcon name={section.icon} className="size-5 shrink-0" />
          <span className={cn('flex-1 truncate', LABEL)}>{section.label}</span>
          <LinkTrailing alert={section.alert} onLight={isActive} />
        </Link>
      </Tooltip>
    </li>
  )
}

/** A la derecha va el aviso de la sección; mientras la página carga, en su lugar gira un indicador. */
function LinkTrailing({ alert, onLight }: { alert: NavSection['alert']; onLight: boolean }) {
  const { pending } = useLinkStatus()
  // Replegado no cabe la cantidad: queda un punto sobre el ícono.
  const small: ReactNode = alert && <span aria-hidden className="absolute top-2 left-7.5 hidden size-2 rounded-full bg-[#ff5c4d] ring-2 ring-white in-data-mini:block" />
  if (pending) return <Loader2 aria-hidden className="size-4 shrink-0 animate-spin opacity-60" />
  return alert ? <>{small}<AlertCount alert={alert} className={cn(LABEL, onLight ? 'bg-primary-foreground/12 text-primary-foreground' : 'bg-primary text-primary-foreground')} /></> : null
}

export function AlertCount({ alert, className }: { alert: NonNullable<NavSection['alert']>; className?: string }) {
  return (
    <span className={cn('grid h-5 min-w-[22px] place-items-center rounded-full bg-danger-soft px-1.5 text-xs font-semibold text-danger tabular-nums', className)}>
      <span aria-hidden>{alert.count > 99 ? '99+' : alert.count}</span>
      <span className="sr-only">, {alert.label}</span>
    </span>
  )
}
