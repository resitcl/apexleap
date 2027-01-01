'use client'

import Link, { useLinkStatus } from 'next/link'
import { Loader2, MessageCircle, Search } from 'lucide-react'
import { Glide } from '@/components/motion/Glide'
import type { NavSection } from '@/lib/navigation'
import { cn } from '@/lib/utils'
import { AccountMenu } from './AccountMenu'
import { ClubMark } from './ClubMark'
import { NavIcon } from './nav-icons'
import { NoticesMenu } from './NoticesMenu'
import { useShell } from './shell-context'

const ITEM = 'relative flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left outline-none transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/50'
const IDLE = 'font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'

/** Menú de computador y tablet. En celular lo reemplaza la barra inferior (`BottomNav`). */
export function Sidebar() {
  const { menu, club, isClub, hasAssistant, openSearch, openAssistant } = useShell()
  const main = menu.sections.filter((s) => !s.footer)
  const footer = menu.sections.filter((s) => s.footer)

  return (
    <aside className="hidden w-62 shrink-0 flex-col bg-sidebar md:flex">
      <div className="flex items-center gap-1 pt-4 pr-2.5 pb-3.5 pl-[18px]">
        <Link href={menu.home} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <ClubMark name={club.name} logoUrl={club.logoUrl} />
          <span className="truncate font-semibold tracking-[-0.01em] text-foreground">{club.name}</span>
        </Link>
        {isClub && <NoticesMenu />}
      </div>

      {isClub && (
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={openSearch}
            className="flex h-9 w-full items-center gap-2 rounded-full bg-foreground/5 px-3 text-subtle-foreground outline-none transition-colors duration-200 hover:bg-foreground/9 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Search aria-hidden className="size-4 shrink-0" />
            <span className="flex-1 text-left">Buscar</span>
            <kbd className="font-sans text-xs">⌘K</kbd>
          </button>
        </div>
      )}

      <nav aria-label="Menú principal" className="flex-1 overflow-y-auto px-3">
        <ul className="relative space-y-0.5">
          <Glide id={`menu-${menu.id}`} className="rounded-xl bg-card shadow-control dark:bg-popover" />
          {main.map((section) => <SidebarLink key={section.id} section={section} />)}
        </ul>
      </nav>

      <div className="space-y-0.5 px-3 pt-3 pb-2.5">
        {hasAssistant && (
          <button type="button" onClick={openAssistant} className={cn(ITEM, IDLE)}>
            <MessageCircle aria-hidden strokeWidth={1.75} className="size-[18px] shrink-0" />
            Asistente
          </button>
        )}
        {footer.length > 0 && (
          <ul className="space-y-0.5">
            {footer.map((section) => <SidebarLink key={section.id} section={section} />)}
          </ul>
        )}
      </div>

      <div className="p-2 pt-0">
        <AccountMenu />
      </div>
    </aside>
  )
}

function SidebarLink({ section }: { section: NavSection }) {
  const { active } = useShell()
  const isActive = active?.section.id === section.id

  return (
    <li>
      <Link
        href={section.tabs[0].href}
        aria-current={isActive ? 'page' : undefined}
        className={cn(ITEM, isActive ? 'bg-card font-semibold text-primary shadow-control in-data-glide:bg-transparent in-data-glide:shadow-none' : IDLE)}
      >
        <NavIcon name={section.icon} className="size-[18px] shrink-0" />
        <span className="flex-1 truncate">{section.label}</span>
        <LinkTrailing alert={section.alert} />
      </Link>
    </li>
  )
}

/** A la derecha va el aviso de la sección; mientras la página carga, en su lugar gira un indicador. */
function LinkTrailing({ alert }: { alert: NavSection['alert'] }) {
  const { pending } = useLinkStatus()
  if (pending) return <Loader2 aria-hidden className="size-4 shrink-0 animate-spin opacity-60" />
  return alert ? <AlertCount alert={alert} /> : null
}

export function AlertCount({ alert }: { alert: NonNullable<NavSection['alert']> }) {
  return (
    <span className="grid h-5 min-w-[22px] place-items-center rounded-full bg-danger-soft px-1.5 text-xs font-semibold text-danger tabular-nums">
      <span aria-hidden>{alert.count > 99 ? '99+' : alert.count}</span>
      <span className="sr-only">, {alert.label}</span>
    </span>
  )
}
