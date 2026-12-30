import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getClubMembershipRole, getClubVocab, hasOwnAthleteProfile } from '@/lib/actions/club-context'
import { DebtNotice } from '@/components/athlete/DebtNotice'
import { PageHeader } from '@/components/shell/PageHeader'
import { Button } from '@/components/ui/button'
import { Callout, EmptyState, Page } from '@/components/ui/page-kit'
import { getAthleteFinancialAccessState } from '@/lib/actions/athlete-enrollment'

const ALLOWED_WHEN_HARD = new Set([
  '/dashboard/athlete/payments',
  '/dashboard/athlete/subscription',
  '/dashboard/athlete/select-plan',
])

function isAllowedWhenHardBlocked(pathname: string): boolean {
  if (ALLOWED_WHEN_HARD.has(pathname)) return true
  return [...ALLOWED_WHEN_HARD].some((prefix) => pathname.startsWith(`${prefix}/`))
}

export default async function AthleteSectionLayout({
  children,
}: {
  children: React.ReactNode
}) {
  let role = 'admin'
  try {
    role = await getClubMembershipRole()
  } catch {
    return <>{children}</>
  }

  if (role !== 'athlete') {
    if (role !== 'admin_athlete' && !(await hasOwnAthleteProfile().catch(() => true))) {
      const vocab = await getClubVocab()
      const athlete = vocab.athlete.toLowerCase()
      return (
        <Page>
          <PageHeader title={`Portal del ${athlete}`} />
          <EmptyState
            title={`Esta sección es para ${vocab.athletes.toLowerCase()}`}
            description={`Tu cuenta es de administración y no tiene ficha de ${athlete}, así que aquí no hay nada que mostrar.`}
            action={<Button asChild><Link href="/dashboard">Volver al inicio</Link></Button>}
          />
        </Page>
      )
    }
    return <>{children}</>
  }

  const pathname = ((await headers()).get('x-pathname') ?? '').replace(/\/$/, '')

  let access: Awaited<ReturnType<typeof getAthleteFinancialAccessState>>
  try {
    access = await getAthleteFinancialAccessState()
  } catch {
    return <>{children}</>
  }

  if (pathname && access.awaitingAdminPaymentConfirmation && pathname !== '/dashboard/athlete') {
    redirect('/dashboard/athlete')
  }

  if (
    pathname &&
    access.delinquency.hardBlocked &&
    !access.awaitingAdminPaymentConfirmation &&
    !isAllowedWhenHardBlocked(pathname)
  ) {
    redirect('/dashboard/athlete/payments?regularizar=1')
  }

  return (
    <>
      {access.delinquency.isLate &&
        !access.delinquency.hardBlocked &&
        !access.awaitingAdminPaymentConfirmation && <DebtNotice message={access.delinquency.message} />}
      {access.delinquency.hardBlocked && !access.awaitingAdminPaymentConfirmation && (
        <div role="alert" className="mb-6">
          <Callout tone="danger">
            <p className="font-medium">Para poder seguir inscrito debes regularizar tu suscripción.</p>
            <p className="text-foreground">Solo puedes usar Pagos y Mi plan hasta regularizar tu situación.</p>
          </Callout>
        </div>
      )}
      {children}
    </>
  )
}
