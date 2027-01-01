import type { Metadata } from "next"
import type { ReactNode } from "react"
import { cookies } from "next/headers"
import { AgreementGateWrapper } from "@/components/agreements/AgreementGateWrapper"
import { AppShell } from "@/components/shell/AppShell"
import type { Notice } from "@/components/shell/shell-context"
import { getSidebarAlerts } from "@/lib/actions/alerts"
import {
  getAccountIdentity, getClubInfo, getClubMembershipRole, getCoachPermissions, hasOwnAthleteProfile,
  isClubAdminRole, isClubStaffRole, type CoachPermissions,
} from "@/lib/actions/club-context"
import { getClubSettings } from "@/lib/actions/settings"
import { isSuperAdmin } from "@/lib/actions/super-admin"
import { isBjj } from "@/lib/belt-progression"
import { clubThemeCss } from "@/lib/club-branding"
import { MINI_COOKIE } from "@/lib/menu-cookie"
import { buildClubMenu, buildPortalMenu } from "@/lib/navigation"
import { isMartialArtsAcademySport } from "@/lib/sport-fields"
import { getSportVocab } from "@/lib/sport-vocab"

export async function generateMetadata(): Promise<Metadata> {
  try {
    const { slug, name, logo_url: logoUrl } = await getClubInfo()
    const logo = logoUrl ?? undefined
    return {
      // Cada página pone el suyo («Pagos») y aquí se agrega el club, que ayuda a quien administra varios.
      title: { default: name, template: `%s | ${name}` },
      manifest: `/${slug}/manifest`,
      appleWebApp: {
        capable: true,
        title: name,
        statusBarStyle: "default",
      },
      ...(logo
        ? {
            icons: {
              icon: [{ url: logo }],
              apple: [{ url: logo }],
            },
          }
        : {}),
    }
  } catch {
    return {}
  }
}

const NO_ALERTS: Awaited<ReturnType<typeof getSidebarAlerts>> = {
  overduePayments: 0, expiringSoonDocs: 0, expiringSubscriptions: 0,
  pendingEnrollments: 0, pendingEnrollmentPaid: 0, paidToday: 0,
  clubName: null, primaryColor: null, secondaryColor: null, logoUrl: null, useBrandPrimaryForUi: true,
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // Todo el armazón se resuelve en UNA ronda paralela. Antes eran 5 awaits en serie y cada uno
  // repetía por dentro `getClubId()` (cookies + consulta a user_clubs): ~10 viajes encadenados
  // a la base antes del primer byte, que en el arranque de la PWA se veían como pantalla negra.
  // `getClubId` y `getClubMembershipRole` están cacheados por request, así que no se duplican.
  const [alertsRes, settingsRes, superAdminRes, roleRes, ownProfileRes, identityRes, coachPermsRes] = await Promise.allSettled([
    getSidebarAlerts(),
    getClubSettings(),
    isSuperAdmin(),
    getClubMembershipRole(),
    // Solo hace falta para admin y coach: alumnos y admin + alumno siempre tienen portal.
    getClubMembershipRole().then((r) => (r === 'admin' || r === 'coach' ? hasOwnAthleteProfile() : true)),
    getAccountIdentity(),
    getClubMembershipRole().then((r) => (r === 'coach' ? getCoachPermissions() : null)),
  ])

  const alerts = alertsRes.status === 'fulfilled' ? alertsRes.value : NO_ALERTS
  const sportType = settingsRes.status === 'fulfilled'
    ? ((settingsRes.value as { sport_type?: string | null })?.sport_type ?? null)
    : null
  const role = roleRes.status === 'fulfilled' ? roleRes.value : 'admin'
  const identity = identityRes.status === 'fulfilled' ? identityRes.value : null
  const hasPortal = ownProfileRes.status === 'fulfilled' && ownProfileRes.value

  const vocab = getSportVocab(sportType)
  const isStaff = isClubStaffRole(role)
  const isAdmin = isClubAdminRole(role)
  // El menú oculta lo que el admin no le delegó al coach; cada página lo vuelve a exigir por su cuenta.
  const coachPerms: Partial<CoachPermissions> = (coachPermsRes.status === 'fulfilled' && coachPermsRes.value) || {}
  const can = (capability: keyof CoachPermissions) => isAdmin || coachPerms[capability] === true

  const clubMenu = isStaff
    ? buildClubMenu({
        vocab,
        isBjj: isBjj(sportType),
        can: { finances: can('finances'), rules: can('rules'), clubConfig: can('club_config'), team: can('team'), admin: isAdmin },
        counts: {
          overduePayments: alerts.overduePayments,
          pendingEnrollments: alerts.pendingEnrollments,
          expiringDocuments: alerts.expiringSoonDocs,
          expiringSubscriptions: alerts.expiringSubscriptions,
        },
      })
    : null
  const portalMenu = !isStaff || hasPortal ? buildPortalMenu(vocab, { isBjj: isBjj(sportType), isMartialArts: isMartialArtsAcademySport(sportType) }) : null

  const people = vocab.athletes.toLowerCase()
  // Los avisos llevan a pantallas del club, y los de cobros solo a quien puede verlas.
  const notices: Notice[] = !isStaff ? [] : [
    {
      id: 'pending-enrollments',
      title: count(alerts.pendingEnrollments, 'solicitud por aprobar', 'solicitudes por aprobar'),
      description: 'Esperan tu respuesta para inscribirse.',
      href: '/dashboard/athletes/pending',
      count: alerts.pendingEnrollments,
    },
    {
      id: 'pending-enrollment-paid',
      title: count(alerts.pendingEnrollmentPaid, 'inscripción pagada por revisar', 'inscripciones pagadas por revisar'),
      description: 'Ya pagaron y falta aprobar su solicitud.',
      href: '/dashboard/athletes/pending',
      count: alerts.pendingEnrollmentPaid,
    },
    ...(can('finances') ? [
      {
        id: 'overdue-payments',
        title: count(alerts.overduePayments, 'pago vencido', 'pagos vencidos'),
        description: `Hay ${people} con cuotas atrasadas.`,
        href: '/dashboard/payments?status=overdue',
        count: alerts.overduePayments,
      },
      {
        id: 'expiring-subs',
        title: count(alerts.expiringSubscriptions, 'suscripción por vencer', 'suscripciones por vencer'),
        description: 'Terminan en los próximos 7 días.',
        href: '/dashboard/subscriptions',
        count: alerts.expiringSubscriptions,
      },
      {
        id: 'paid-today',
        title: count(alerts.paidToday, 'pago registrado hoy', 'pagos registrados hoy'),
        description: 'Confirmados durante el día.',
        href: '/dashboard/payments?status=paid',
        count: alerts.paidToday,
      },
    ] : []),
    {
      id: 'expiring-docs',
      title: count(alerts.expiringSoonDocs, 'documento por vencer', 'documentos por vencer'),
      description: 'Vencen en los próximos 30 días.',
      href: '/dashboard/documents',
      count: alerts.expiringSoonDocs,
    },
  ].filter((n) => n.count > 0)

  const themeCss = clubThemeCss(alerts.primaryColor, alerts.useBrandPrimaryForUi)

  return (
    <>
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      <AppShell
        data={{
          club: { name: alerts.clubName ?? 'ApexLeap', logoUrl: alerts.logoUrl },
          user: { name: identity?.name || identity?.email || 'Tu cuenta', email: identity?.email ?? null },
          roles: { club: role === 'coach' ? vocab.coach : 'Administración', portal: vocab.athlete },
          menus: { club: clubMenu, portal: portalMenu },
          notices,
          mini: (await cookies()).get(MINI_COOKIE)?.value === '1',
          isSuperAdmin: superAdminRes.status === 'fulfilled' && superAdminRes.value,
        }}
      >
        <AgreementGateWrapper>{children}</AgreementGateWrapper>
      </AppShell>
    </>
  )
}
