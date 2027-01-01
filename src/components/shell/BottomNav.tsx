'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { ArrowLeftRight, Building2, Ellipsis, LogOut, MessageCircle, UserRound } from 'lucide-react'
import { Glide } from '@/components/motion/Glide'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { splitForBar, type NavSection } from '@/lib/navigation'
import { cn } from '@/lib/utils'
import { AccountAvatar, THEMES, useAccount } from './AccountMenu'
import { NavIcon } from './nav-icons'
import { AlertCount } from './Sidebar'
import { useShell } from './shell-context'

// Cada opción ocupa según su nombre: así «Campeonatos» se lee entero en un celular angosto.
const TAB = 'relative flex h-12 min-w-0 flex-auto flex-col items-center justify-center gap-1 rounded-[1.375rem] text-xs outline-none transition-[color,scale] duration-200 ease-fluid active:scale-95 focus-visible:ring-[3px] focus-visible:ring-ring/50'
const ROW = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-medium outline-none hover:bg-accent focus-visible:bg-accent [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground'

/** Menú de celular: hasta cinco opciones siempre a mano y el resto en la hoja «Más». */
export function BottomNav() {
  const { menu, active } = useShell()
  const [open, setOpen] = useState(false)
  const { bar, more } = splitForBar(menu)
  const inMore = more.some((s) => s.id === active?.section.id)

  return (
    // Flota sobre la página. Tiene nombre propio en los cambios de pantalla, para quedar siempre encima.
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-linear-to-t from-canvas via-canvas/70 to-transparent px-3 pt-6 pb-[calc(0.625rem+env(safe-area-inset-bottom))] [view-transition-name:bottom-nav] md:hidden">
    <nav aria-label="Menú principal" className="on-stage pointer-events-auto relative flex rounded-[1.75rem] bg-stage p-1.5 shadow-[0_18px_40px_-14px_rgb(0_0_0/0.55)]">
      <Glide id={`bar-${menu.id}`} className="rounded-[1.375rem] bg-primary" />
      {bar.map((section) => {
        const isActive = active?.section.id === section.id
        return (
          <Link
            key={section.id}
            href={section.tabs[0].href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(TAB, isActive ? 'bg-primary font-semibold text-primary-foreground in-data-glide:bg-transparent' : 'font-medium text-muted-foreground')}
          >
            <span className="relative">
              <NavIcon name={section.icon} className="size-[22px]" />
              {section.alert && <Dot label={section.alert.label} />}
            </span>
            <span className="max-w-full truncate px-0.5">{section.label}</span>
          </Link>
        )
      })}
      {more.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-current={inMore ? 'true' : undefined}
            className={cn(TAB, inMore ? 'bg-primary font-semibold text-primary-foreground in-data-glide:bg-transparent' : 'font-medium text-muted-foreground')}
          >
            <span className="relative">
              <Ellipsis aria-hidden strokeWidth={1.75} className="size-[22px]" />
              {more.some((s) => s.alert) && <Dot label="hay avisos" />}
            </span>
            Más
          </button>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent side="bottom" title="Más" titleHidden>
              <MoreSheet sections={more} onDone={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
        </>
      )}
    </nav>
    </div>
  )
}

function Dot({ label }: { label: string }) {
  return (
    <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-[#ff5c4d] ring-2 ring-white">
      <span className="sr-only">, {label}</span>
    </span>
  )
}

function MoreSheet({ sections, onDone }: { sections: NavSection[]; onDone: () => void }) {
  const pathname = usePathname()
  const { active, hasAssistant, role, openAssistant } = useShell()
  const { theme, setTheme } = useTheme()
  const account = useAccount()

  const link = (href: string, icon: ReactNode, label: string, extra?: ReactNode, current = false) => (
    <li key={href}>
      <Link
        href={href}
        onClick={onDone}
        aria-current={current || pathname === href ? 'page' : undefined}
        className={cn(ROW, current && 'bg-primary-soft font-semibold text-primary [&_svg]:text-primary')}
      >
        {icon}
        <span className="flex-1 truncate">{label}</span>
        {extra}
      </Link>
    </li>
  )

  return (
    <div className="overflow-y-auto p-2 pt-3">
      <ul>
        {sections.map((s) =>
          link(s.tabs[0].href, <NavIcon name={s.icon} />, s.label, s.alert && <AlertCount alert={s.alert} />, active?.section.id === s.id))}
        {hasAssistant && (
          <li>
            <button type="button" onClick={() => { onDone(); openAssistant() }} className={ROW}>
              <MessageCircle aria-hidden strokeWidth={1.75} /> Asistente
            </button>
          </li>
        )}
      </ul>

      <div className="mt-2 border-t pt-2">
        <div className="flex items-center gap-3 px-3 py-2">
          <AccountAvatar name={account.name} imageUrl={account.imageUrl} className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-medium">{account.name}</p>
            <p className="truncate text-xs text-subtle-foreground">{role}</p>
          </div>
        </div>
        <ul>
          {account.switchTo && link(account.switchTo.href, <ArrowLeftRight aria-hidden />, account.switchTo.label)}
          <li>
            <button type="button" onClick={() => { onDone(); account.openProfile() }} className={ROW}>
              <UserRound aria-hidden /> Tu cuenta
            </button>
          </li>
          {account.canSeeAllClubs && link('/super-admin', <Building2 aria-hidden />, 'Todos los clubes')}
          <li>
            <button type="button" onClick={account.signOut} className={ROW}>
              <LogOut aria-hidden /> Cerrar sesión
            </button>
          </li>
        </ul>
        <fieldset className="mt-2 grid grid-cols-3 gap-1 relative rounded-full bg-muted p-1">
          <Glide id="theme" className="rounded-full bg-primary" />
          <legend className="sr-only">Tema</legend>
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={theme === t.value}
              onClick={() => setTheme(t.value)}
              className={cn('relative h-10 rounded-full text-sm font-medium', theme === t.value ? 'bg-primary text-primary-foreground in-data-glide:bg-transparent' : 'text-muted-foreground')}
            >
              {t.value === 'system' ? 'Automático' : t.label}
            </button>
          ))}
        </fieldset>
      </div>
    </div>
  )
}
