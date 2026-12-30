import type { ReactNode } from 'react'
import Link from 'next/link'
import { BeltPanel } from '@/components/graduations/BeltPanel'
import { subscriptionStatus } from '@/components/subscriptions/status'
import { Badge } from '@/components/ui/badge'
import { DataList, Panel } from '@/components/ui/page-kit'
import type { AthleteListItem } from '@/lib/athlete-list'
import { currentSubscription } from '@/lib/athlete-rules'
import { beltProgress, countClasses, isBjj, isRankField, readGraduations, readRank, yearAge, type BeltProgression } from '@/lib/belt-progression'
import { daysBetweenYmd, formatInClubZone } from '@/lib/billing-utils'
import { formatDay, formatPlanPrice, plural } from '@/lib/format'
import { getSportConfig, getSportFieldDisplayValue } from '@/lib/sport-fields'
import { AttendanceCalendar } from './AttendanceCalendar'
import { monthBefore } from './AttendanceTab'
import type { AthleteProfile, ProfilePlan } from './data'
import { PaymentRows } from './PaymentRows'
import { BillingDayButton, PlanButton } from './PlanDialogs'

const LAST_PAYMENTS = 5

export function SummaryTab({ profile, summary, today, timeZone, noun, sport, progression, plans, canCharge, tabHref }: {
  profile: AthleteProfile
  summary: AthleteListItem
  today: string
  timeZone: string
  /** «clase» y «clases», o «entrenamiento»: como se llaman en este deporte. */
  noun: { one: string; many: string }
  sport: string | null
  /** Las clases que pide cada grado y cada cinturón. Solo en jiu-jitsu. */
  progression: BeltProgression | null
  /** Los planes que se pueden asignar. */
  plans: ProfilePlan[]
  canCharge: boolean
  tabHref: (tab: string) => string
}) {
  const { payments, archivedAt } = profile
  const month = monthBefore(today, 0)
  const visits = profile.visits.filter((v) => v.valid && v.day.startsWith(month))
  const seeAll = (tab: string) => <Link href={tabHref(tab)} className="font-medium text-primary hover:underline">Ver todos</Link>

  return (
    // En el celular es una sola columna, con el cinturón primero.
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid gap-6 max-lg:contents">
        <PlanPanel profile={profile} today={today} timeZone={timeZone} plans={plans} canCharge={canCharge && !archivedAt} />

        <Panel flush title="Últimos pagos" aside={payments.length > LAST_PAYMENTS && seeAll('pagos')}>
          {payments.length > 0
            ? <PaymentRows payments={payments.slice(0, LAST_PAYMENTS)} today={today} />
            : <p className="border-t border-row px-4 py-10 text-center text-muted-foreground md:px-5">Todavía no tiene pagos.</p>}
        </Panel>
      </div>

      <div className="grid gap-6 max-lg:contents">
        {progression && (
          <div className="max-lg:order-first">
            <ProfileBelt profile={profile} progression={progression} today={today} timeZone={timeZone} />
          </div>
        )}

        <Panel
          title={`Asistencia de ${formatDay(today, { month: 'long' })}`}
          aside={<span className="text-muted-foreground tabular-nums">{plural(visits.length, noun.one, noun.many)}</span>}
        >
          <AttendanceCalendar month={month} days={new Set(visits.map((v) => v.day))} today={today} />
        </Panel>

        <PersonPanel profile={profile} age={summary.age} timeZone={timeZone} />
        <SportPanel profile={profile} sport={sport} />
      </div>
    </div>
  )
}

function PlanPanel({ profile, today, timeZone, plans, canCharge }: {
  profile: AthleteProfile
  today: string
  timeZone: string
  plans: ProfilePlan[]
  canCharge: boolean
}) {
  const subscription = currentSubscription(profile.subscriptions)
  const plan = subscription?.plan ?? null
  const active = subscription?.status === 'active'
  const change = { athleteId: profile.id, person: profile.name, plans, timeZone, current: active ? plan : null }

  if (!subscription || !plan) {
    return (
      <Panel title="Plan">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="flex-1 basis-52 text-muted-foreground">No tiene un plan, así que no se le emiten cuotas.</p>
          {canCharge && <PlanButton {...change} variant="default" />}
        </div>
      </Panel>
    )
  }

  const status = subscriptionStatus(subscription.status)
  const next = active ? subscription.next_billing_date : null
  const repeats = plan.billing_cycle !== 'single' && Number(plan.price) > 0
  const cells: [string, ReactNode][] = [
    [active ? 'Plan actual' : 'Último plan', <>{plan.name}{!active && <Badge variant={status.variant} className="ml-2">{status.label}</Badge>}</>],
    ['Valor', formatPlanPrice(plan.price, plan.billing_cycle)],
  ]
  if (active) {
    cells.push(['Próximo cobro', !repeats ? 'No se vuelve a cobrar' : (
      <>
        {next ? formatDay(next, { day: 'numeric', month: 'long' }) : 'Sin fecha'}
        <span className="block font-normal text-muted-foreground">
          {next && <>{untilText(daysBetweenYmd(today, next))}{canCharge && ' · '}</>}
          {canCharge && (
            <BillingDayButton athleteId={profile.id} person={profile.name} day={subscription.billing_anchor_day} cycle={plan.billing_cycle} timeZone={timeZone} />
          )}
        </span>
      </>
    )])
  }

  return (
    <Panel title="Plan" aside={canCharge && <PlanButton {...change} />}>
      <dl className="grid gap-4 sm:grid-cols-3">
        {cells.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

const untilText = (days: number) =>
  days === 0 ? 'Es hoy' : days < 0 ? `Pasó hace ${plural(-days, 'día', 'días')}` : days === 1 ? 'Es mañana' : `En ${days} días`

function PersonPanel({ profile, age, timeZone }: { profile: AthleteProfile; age: number | null; timeZone: string }) {
  const edit = `/dashboard/athletes/${profile.id}/edit`
  const orAdd = (value: ReactNode) =>
    value || (profile.archivedAt ? 'Sin registrar' : <Link href={edit} className="text-primary hover:underline">Agregar</Link>)

  return (
    <Panel title="Datos" aside={!profile.archivedAt && <Link href={edit} className="font-medium text-primary hover:underline">Editar</Link>}>
      <DataList
        items={[
          { label: 'Correo', value: orAdd(profile.email && <a href={`mailto:${profile.email}`} className="hover:underline">{profile.email}</a>) },
          { label: 'Teléfono', value: orAdd(profile.phone && <a href={`tel:${profile.phone.replace(/\s/g, '')}`} className="hover:underline">{profile.phone}</a>) },
          { label: 'RUT o documento', value: orAdd(profile.document) },
          { label: 'Nacimiento', value: orAdd(profile.birthDate && `${formatDay(profile.birthDate, { day: 'numeric', month: 'long', year: 'numeric' })}${age === null ? '' : ` (${plural(age, 'año', 'años')})`}`) },
          { label: 'Contacto de emergencia', value: orAdd([profile.emergencyContact, profile.emergencyPhone].filter(Boolean).join(', ')) },
          { label: 'Inscripción', value: formatInClubZone(profile.createdAt, { month: 'long', year: 'numeric' }, timeZone) },
          { label: 'Portal', value: profile.hasAccount ? 'Tiene cuenta' : 'Sin cuenta' },
        ]}
      />
    </Panel>
  )
}

function ProfileBelt({ profile, progression, today, timeZone }: {
  profile: AthleteProfile
  progression: BeltProgression
  today: string
  timeZone: string
}) {
  const { technicalMeta: meta } = profile
  const rank = readRank(meta)
  const visits = profile.visits.filter((v) => v.valid).map((v) => v.at)
  return (
    <BeltPanel
      athleteId={profile.id}
      person={profile.name}
      rank={rank}
      progress={rank && beltProgress(rank, countClasses(meta, visits, progression, timeZone), progression, yearAge(profile.birthDate, today))}
      graduations={readGraduations(meta)}
      today={today}
      readOnly={!!profile.archivedAt}
    />
  )
}

/** Los datos de su deporte. El cinturón del jiu-jitsu tiene panel propio. */
function SportPanel({ profile, sport }: { profile: AthleteProfile; sport: string | null }) {
  const config = getSportConfig(sport)
  const { technicalMeta: meta, jerseyNumber } = profile
  const items = [
    jerseyNumber !== null && !config?.hideJerseyNumber && { label: 'Camiseta', value: jerseyNumber },
    ...(config?.fields ?? []).map((field) => {
      if (isBjj(sport) && isRankField(field)) return false
      const value = getSportFieldDisplayValue(sport, field.key, meta[field.key])
      return !!value && { label: field.label, value }
    }),
  ].filter((item) => !!item)
  if (!config || items.length === 0) return null

  return (
    <Panel title={config.label}>
      <DataList items={items} />
    </Panel>
  )
}
