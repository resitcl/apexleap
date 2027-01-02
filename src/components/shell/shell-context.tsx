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
  club: { name: string; logoUrl: string | null }
  user: { name: string; email: string | null; photoUrl: string | null }
  /** Cómo se presenta la cuenta en cada menú: «Administración», «Sensei», «Alumno»… */
  roles: { club: string; portal: string }
  /** `club` es el menú de quien administra: el del club o, en la administración general, el de todos. */
  menus: { club: NavMenu | null; portal: NavMenu | null }
  notices: Notice[]
  isSuperAdmin: boolean
  /** Dejó el menú replegado la última vez. Viene de una cookie, para que la página llegue ya así. */
  mini: boolean
}

type ShellContext = ShellData & {
  /** Menú que corresponde a la pantalla actual. */
  menu: NavMenu
  /** El otro menú, si la cuenta administra el club y además tiene ficha. */
  otherMenu: NavMenu | null
  role: string
  active: { section: NavSection; tab: NavTab } | null
  /** El buscador y los avisos son del equipo del club: no están en el portal ni en la administración general. */
  isClub: boolean
  /** El portal no tiene asistente. */
  hasAssistant: boolean
  toggleMini: () => void
  openSearch: () => void
  openAssistant: () => void
  openAccount: () => void
}

export const ShellContext = createContext<ShellContext | null>(null)

export function useShell(): ShellContext {
  const value = useContext(ShellContext)
  if (!value) throw new Error('useShell solo funciona dentro de AppShell')
  return value
}
