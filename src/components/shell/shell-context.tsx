'use client'

import { createContext, useContext } from 'react'
import type { NavMenu, NavSection, NavTab } from '@/lib/navigation'

export type Notice = {
  id: string
  title: string
  description: string
  href: string
  count: number
}

export type ShellData = {
  club: { name: string; logoUrl: string | null; color: string }
  user: { name: string; email: string | null }
  /** Cómo se presenta la cuenta en cada menú: «Administración», «Sensei», «Alumno»… */
  roles: { club: string; portal: string }
  menus: { club: NavMenu | null; portal: NavMenu | null }
  notices: Notice[]
  isSuperAdmin: boolean
}

type ShellContext = ShellData & {
  /** Menú que corresponde a la pantalla actual. */
  menu: NavMenu
  /** El otro menú, si la cuenta administra el club y además tiene ficha. */
  otherMenu: NavMenu | null
  role: string
  active: { section: NavSection; tab: NavTab } | null
  /** El buscador, los avisos y el asistente son del equipo del club, no del portal. */
  isClub: boolean
  openSearch: () => void
  openAssistant: () => void
}

export const ShellContext = createContext<ShellContext | null>(null)

export function useShell(): ShellContext {
  const value = useContext(ShellContext)
  if (!value) throw new Error('useShell solo funciona dentro de AppShell')
  return value
}
