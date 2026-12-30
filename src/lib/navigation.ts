import type { SportVocab } from '@/lib/sport-vocab'

/**
 * Menú de la app, en un solo lugar: lo usan el menú lateral, la barra inferior del celular, las
 * pestañas de cada pantalla y el buscador. Son datos planos (sin componentes) porque el layout los
 * arma en el servidor, donde se conocen el rol, los permisos y el deporte, y los pasa al cliente.
 */

export type NavIcon =
  | 'home' | 'people' | 'calendar' | 'trophy' | 'wallet' | 'chart'
  | 'megaphone' | 'play' | 'package' | 'settings' | 'user' | 'building'

export type NavTab = {
  href: string
  label: string
  /** Pendientes que se muestran junto al nombre, y qué son: «4 por vencer». */
  count?: number
  countLabel?: string
  /** Otras rutas que pertenecen a esta pestaña. */
  also?: string[]
}

export type NavSection = {
  id: string
  label: string
  icon: NavIcon
  tabs: NavTab[]
  /** Aviso en rojo junto al nombre, con la frase que oye un lector de pantalla. */
  alert?: { count: number; label: string }
  /** Va al pie del menú lateral, separada del trabajo diario. */
  footer?: boolean
}

export type NavMenu = {
  id: 'club' | 'portal' | 'admin'
  home: string
  sections: NavSection[]
  /** Secciones de la barra inferior del celular; el resto queda en «Más». */
  bar: string[]
}

type ClubMenuInput = {
  vocab: SportVocab
  /** Academia de jiu-jitsu: agrega las graduaciones y los campeonatos de Smoothcomp. */
  isBjj: boolean
  can: {
    finances: boolean
    rules: boolean
    clubConfig: boolean
    team: boolean
    /** Administra el club: comunicaciones, medios de pago y correos no se delegan. */
    admin: boolean
  }
  counts: {
    overduePayments: number
    pendingEnrollments: number
    expiringDocuments: number
    expiringSubscriptions: number
  }
}

export function buildClubMenu({ vocab, isBjj, can, counts }: ClubMenuInput): NavMenu {
  const billing: NavSection = {
    id: 'billing',
    label: 'Cobros',
    icon: 'wallet',
    alert: counts.overduePayments > 0
      ? { count: counts.overduePayments, label: counts.overduePayments === 1 ? '1 pago vencido' : `${counts.overduePayments} pagos vencidos` }
      : undefined,
    tabs: [
      { href: '/dashboard/payments', label: 'Pagos', count: counts.overduePayments, countLabel: counts.overduePayments === 1 ? 'vencido' : 'vencidos' },
      { href: '/dashboard/subscriptions', label: 'Suscripciones', count: counts.expiringSubscriptions, countLabel: 'por vencer esta semana' },
      { href: '/dashboard/plans', label: 'Planes' },
    ],
  }

  const sections: (NavSection | false)[] = [
    { id: 'home', label: 'Inicio', icon: 'home', tabs: [{ href: '/dashboard', label: 'Inicio' }] },
    {
      id: 'people',
      label: vocab.athletes,
      icon: 'people',
      tabs: only(
        { href: '/dashboard/athletes', label: 'Lista' },
        isBjj && { href: '/dashboard/graduations', label: 'Graduaciones' },
        { href: '/dashboard/athletes/pending', label: 'Solicitudes', count: counts.pendingEnrollments, countLabel: 'por revisar' },
        { href: '/dashboard/documents', label: 'Documentos', count: counts.expiringDocuments, countLabel: 'por vencer este mes' },
      ),
    },
    {
      id: 'classes',
      label: 'Clases',
      icon: 'calendar',
      tabs: [
        { href: '/dashboard/calendar', label: 'Calendario' },
        { href: '/dashboard/attendance', label: 'Asistencia' },
        { href: '/dashboard/coach', label: vocab.coach },
      ],
    },
    vocab.isTeamSport && {
      id: 'matches',
      label: 'Partidos',
      icon: 'trophy',
      tabs: [
        { href: '/dashboard/matches', label: 'Partidos' },
        { href: '/dashboard/rosters', label: vocab.rosters },
        { href: '/dashboard/competitions', label: vocab.competitions },
        { href: '/dashboard/coach/board', label: 'Pizarra' },
      ],
    },
    isBjj && { id: 'tournaments', label: vocab.competitions, icon: 'trophy', tabs: [{ href: '/dashboard/tournaments', label: vocab.competitions }] },
    can.finances && billing,
    can.finances
      ? {
          id: 'finances',
          label: 'Finanzas',
          icon: 'chart',
          tabs: [
            { href: '/dashboard/finances', label: 'Balance' },
            { href: '/dashboard/stats', label: 'Reportes' },
          ],
        }
      : { id: 'finances', label: 'Reportes', icon: 'chart', tabs: [{ href: '/dashboard/stats', label: 'Reportes' }] },
    can.admin
      ? {
          id: 'communication',
          label: 'Comunicación',
          icon: 'megaphone',
          tabs: [
            { href: '/dashboard/communications', label: 'Mensajes' },
            { href: '/dashboard/media', label: 'Contenido' },
          ],
        }
      : { id: 'communication', label: 'Contenido', icon: 'play', tabs: [{ href: '/dashboard/media', label: 'Contenido' }] },
    { id: 'inventory', label: 'Inventario', icon: 'package', tabs: [{ href: '/dashboard/inventory', label: 'Inventario' }] },
    {
      id: 'settings',
      label: 'Configuración',
      icon: 'settings',
      footer: true,
      tabs: only(
        can.clubConfig && { href: '/dashboard/settings', label: 'General' },
        can.team && { href: '/dashboard/settings/team', label: 'Equipo' },
        { href: '/dashboard/venues', label: 'Sedes' },
        { href: '/dashboard/settings?tab=categories', label: 'Categorías' },
        { href: '/dashboard/settings/seasons', label: 'Temporadas' },
        can.rules && { href: '/dashboard/rules', label: 'Reglas' },
        { href: '/dashboard/settings/agreements', label: 'Acuerdos' },
        can.admin && { href: '/dashboard/settings?tab=payments', label: 'Medios de pago' },
        can.admin && { href: '/dashboard/settings?tab=templates', label: 'Correos' },
        can.clubConfig && { href: '/dashboard/settings/landing', label: 'Página web' },
      ),
    },
  ]

  return {
    id: 'club',
    home: '/dashboard',
    sections: only(...sections),
    bar: ['home', 'people', 'classes', 'billing', 'matches', 'tournaments', 'communication', 'finances'],
  }
}

export function buildPortalMenu(vocab: SportVocab, { isBjj, isMartialArts }: { isBjj: boolean; isMartialArts: boolean }): NavMenu {
  const content: NavTab = { href: '/dashboard/athlete/content', label: 'Contenido' }
  // Quien ya tiene cinco secciones lleva el contenido con las clases: así caben todas en la barra del celular.
  const contentInClasses = vocab.isTeamSport || isBjj

  return {
    id: 'portal',
    home: '/dashboard/athlete',
    sections: only<NavSection>(
      { id: 'home', label: 'Inicio', icon: 'home', tabs: [{ href: '/dashboard/athlete', label: 'Inicio' }] },
      {
        id: 'classes',
        label: 'Clases',
        icon: 'calendar',
        tabs: only(
          { href: '/dashboard/athlete/schedule', label: 'Horarios' },
          { href: '/dashboard/athlete/attendance', label: 'Asistencia' },
          isBjj && { href: '/dashboard/athlete/progress', label: 'Progreso' },
          contentInClasses && content,
        ),
      },
      vocab.isTeamSport && {
        id: 'matches',
        label: 'Partidos',
        icon: 'trophy',
        tabs: [
          { href: '/dashboard/athlete/matches', label: 'Partidos' },
          { href: '/dashboard/athlete/rosters', label: 'Citaciones' },
          { href: '/dashboard/athlete/stats', label: 'Estadísticas' },
        ],
      },
      isBjj && {
        id: 'tournaments',
        label: vocab.competitions,
        icon: 'trophy',
        tabs: [
          { href: '/dashboard/athlete/tournaments', label: 'Próximos' },
          { href: '/dashboard/athlete/logros', label: `Mis ${vocab.competitions.toLowerCase()}` },
        ],
      },
      {
        id: 'billing',
        label: 'Pagos',
        icon: 'wallet',
        tabs: [
          { href: '/dashboard/athlete/payments', label: 'Pagos' },
          { href: '/dashboard/athlete/subscription', label: 'Mi plan', also: ['/dashboard/athlete/select-plan'] },
        ],
      },
      !contentInClasses && { id: 'content', label: 'Contenido', icon: 'play', tabs: [content] },
      {
        id: 'profile',
        label: 'Perfil',
        icon: 'user',
        tabs: only(
          { href: '/dashboard/athlete/profile', label: 'Datos' },
          { href: '/dashboard/athlete/documents', label: 'Documentos' },
          isMartialArts && !isBjj && { href: '/dashboard/athlete/logros', label: 'Torneos y logros' },
        ),
      },
    ),
    bar: ['home', 'classes', 'matches', 'tournaments', 'billing', 'content', 'profile'],
  }
}

/** Administración general: todos los clubes. La ve solo quien opera ApexLeap. */
export const ADMIN_MENU: NavMenu = {
  id: 'admin',
  home: '/super-admin',
  sections: [
    { id: 'clubs', label: 'Clubes', icon: 'building', tabs: [{ href: '/super-admin', label: 'Clubes', also: ['/super-admin/clubs'] }] },
    { id: 'billing', label: 'Facturación', icon: 'wallet', tabs: [{ href: '/super-admin/billing', label: 'Facturación' }] },
  ],
  bar: ['clubs', 'billing'],
}

function only<T>(...items: (T | false)[]): T[] {
  return items.filter((item): item is T => item !== false)
}

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`)

/** ¿La ruta es del portal del alumno? `/dashboard/athletes` es la lista del club, no el portal. */
export const isPortalPath = (pathname: string) => under(pathname, '/dashboard/athlete')

/**
 * Sección y pestaña de la ruta actual: gana la dirección más específica que la contiene. El inicio
 * de cada menú solo calza exacto; si no, quedaría marcado en cualquier pantalla sin opción propia.
 */
export function findActive(menu: NavMenu, pathname: string, tabParam: string | null) {
  let best: { section: NavSection; tab: NavTab; score: number } | null = null

  for (const section of menu.sections) {
    for (const tab of section.tabs) {
      const [path, query] = tab.href.split('?')
      const paths = [path, ...(tab.also ?? [])].filter((p) => (p === menu.home ? pathname === p : under(pathname, p)))
      if (paths.length === 0) continue
      const wanted = query ? new URLSearchParams(query).get('tab') : null
      // Con `?tab=` propio solo calza ese valor; sin él, la pestaña cubre el resto de la pantalla.
      if (wanted && wanted !== tabParam) continue
      const score = Math.max(...paths.map((p) => p.length)) + (wanted ? 0.5 : 0)
      if (!best || score > best.score) best = { section, tab, score }
    }
  }

  return best && { section: best.section, tab: best.tab }
}

/** Reparte el menú entre la barra inferior del celular (hasta 5 opciones) y la hoja «Más». */
export function splitForBar(menu: NavMenu): { bar: NavSection[]; more: NavSection[] } {
  const preferred = menu.bar
    .map((id) => menu.sections.find((s) => s.id === id))
    .filter((s): s is NavSection => !!s)
  if (preferred.length === menu.sections.length && preferred.length <= 5) return { bar: preferred, more: [] }
  const bar = preferred.slice(0, 4)
  return { bar, more: menu.sections.filter((s) => !bar.includes(s)) }
}
