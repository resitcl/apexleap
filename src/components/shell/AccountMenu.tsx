'use client'

import { useRouter } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { useTheme } from 'next-themes'
import { ArrowLeftRight, Building2, ChevronsUpDown, LogOut, Moon, UserRound } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { initials } from './ClubMark'
import { useShell } from './shell-context'

/** Nombre y foto de la cuenta. El servidor ya trae el nombre, así que no parpadea mientras carga Clerk. */
export function useAccount() {
  const { user: clerkUser } = useUser()
  const { user, menu, otherMenu, isSuperAdmin } = useShell()
  const { signOut, openUserProfile } = useClerk()

  return {
    name: clerkUser?.fullName || user.name,
    imageUrl: clerkUser?.hasImage ? clerkUser.imageUrl : undefined,
    openProfile: () => openUserProfile(),
    signOut: () => signOut({ redirectUrl: '/' }),
    /** Pasar del panel al portal propio, o volver al panel. */
    switchTo: menu.id === 'admin'
      ? { href: '/dashboard', label: 'Volver al panel del club' }
      : otherMenu && { href: otherMenu.home, label: menu.id === 'club' ? 'Ver mi portal' : 'Volver al panel del club' },
    canSeeAllClubs: isSuperAdmin && menu.id !== 'admin',
  }
}

export function AccountAvatar({ name, imageUrl, className }: { name: string; imageUrl?: string; className?: string }) {
  return (
    <Avatar className={className}>
      <AvatarImage src={imageUrl} alt="" />
      <AvatarFallback className="text-xs font-semibold">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

export const THEMES = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'system', label: 'Según el equipo' },
]

/** Cuenta, cambio de vista, tema y salida. `compact` deja solo la foto, para el encabezado del celular. */
export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const { role } = useShell()
  const account = useAccount()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={compact ? `Tu cuenta, ${account.name}` : undefined}
        className={cn(
          'flex items-center rounded-lg outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
          compact ? 'size-11 justify-center rounded-full' : 'w-full gap-2.5 p-2 text-left hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent',
        )}
      >
        <AccountAvatar name={account.name} imageUrl={account.imageUrl} className={compact ? 'size-9' : undefined} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-foreground">{account.name}</span>
              <span className="block truncate text-xs text-subtle-foreground">{role}</span>
            </span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-subtle-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? 'bottom' : 'top'}
        align={compact ? 'end' : 'start'}
        className={compact ? 'min-w-56' : 'w-(--radix-dropdown-menu-trigger-width)'}
      >
        {account.switchTo && (
          <DropdownMenuItem onSelect={() => router.push(account.switchTo!.href)}>
            <ArrowLeftRight /> {account.switchTo.label}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={account.openProfile}>
          <UserRound /> Tu cuenta
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger><Moon /> Tema</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              {THEMES.map((t) => <DropdownMenuRadioItem key={t.value} value={t.value}>{t.label}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {account.canSeeAllClubs && (
          <DropdownMenuItem onSelect={() => router.push('/super-admin')}>
            <Building2 /> Todos los clubes
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={account.signOut}>
          <LogOut /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
