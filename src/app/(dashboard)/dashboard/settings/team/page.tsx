export const dynamic = "force-dynamic"

import type { ReactNode } from "react"
import { auth } from "@clerk/nextjs/server"
import { ChevronDown } from "lucide-react"
import { getTeamData } from "@/lib/actions/team"
import { getClubMembershipRole, getClubVocab, getCoachPermissions, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { formatInClubZone } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, Page, Panel, rowClass } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { CoachPermissionsForm } from "@/components/settings/CoachPermissionsForm"
import { SettingsColumn } from "@/components/settings/SettingsBlock"
import { InviteButton, MemberActions, RevokeInvitationButton } from "@/components/settings/TeamActions"
import { roleLabel, type TeamRole } from "@/components/settings/team-roles"

export const metadata = { title: "Equipo" }

type Team = Awaited<ReturnType<typeof getTeamData>>

export default async function TeamPage() {
  await requireClubCapabilityPage('team')

  const [{ userId }, role, vocab, timeZone, team] = await Promise.all([
    auth(),
    getClubMembershipRole(),
    getClubVocab(),
    getClubTimeZone(),
    getTeamData().catch((): Team | null => null),
  ])
  const isAdmin = role === 'admin' || role === 'admin_athlete'

  if (!team) {
    return (
      <Page>
        <PageHeader />
        <Callout tone="danger">No se pudo cargar el equipo. Actualiza la página para intentarlo de nuevo.</Callout>
      </Page>
    )
  }

  const athleteLabel = vocab.athlete
  const staff = team.members.filter((m) => m.role !== 'athlete')
  const athletes = team.members.filter((m) => m.role === 'athlete')
  const pending = team.invitations.filter((i) => i.status === 'pending')
  const past = team.invitations.filter((i) => i.status !== 'pending')

  const members = (list: Team['members']) => (
    <ul>
      {list.map((m) => {
        const name = m.name ?? m.email ?? 'Sin nombre'
        const isMe = m.user_id === userId
        return (
          <li key={m.user_id} className={`${rowClass} border-t`}>
            <PersonAvatar name={name} />
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">{name}{isMe && <span className="font-normal text-muted-foreground"> (tú)</span>}</p>
              <p className="break-words text-muted-foreground">
                {[roleLabel(m.role, athleteLabel), m.email !== name && m.email].filter(Boolean).join(' · ')}
              </p>
            </div>
            <MemberActions
              member={{ userId: m.user_id, name, role: m.role as TeamRole }}
              athleteLabel={athleteLabel}
              canChangeRole={isAdmin}
              canRemove={!isMe}
            />
          </li>
        )
      })}
    </ul>
  )

  const invitations = (list: Team['invitations'], status: (i: Team['invitations'][number]) => ReactNode) => (
    <ul>
      {list.map((i) => (
        <li key={i.id} className={`${rowClass} border-t`}>
          <div className="min-w-0 flex-1">
            <p className="font-medium break-words">{i.email}</p>
            <p className="text-muted-foreground">
              {roleLabel(i.role, athleteLabel)} · enviada el {formatInClubZone(i.created_at, { day: 'numeric', month: 'short', year: 'numeric' }, timeZone)}
            </p>
          </div>
          {status(i)}
        </li>
      ))}
    </ul>
  )

  return (
    <Page>
      <PageHeader actions={<InviteButton clubSlug={team.clubSlug} athleteLabel={athleteLabel} />} />
      <SettingsColumn>
        <Panel title="Administradores y entrenadores" flush>
          {staff.length > 0 ? members(staff) : <p className="px-4 pb-4 text-muted-foreground md:px-5">Todavía no hay administradores ni entrenadores.</p>}
        </Panel>

        {pending.length > 0 && (
          <Panel title="Invitaciones pendientes" flush>
            {invitations(pending, (i) => <RevokeInvitationButton id={i.id} email={i.email} />)}
          </Panel>
        )}

        {athletes.length > 0 && (
          <Folded title={`${vocab.athletes} con cuenta`} count={athletes.length}>{members(athletes)}</Folded>
        )}
        {past.length > 0 && (
          <Folded title="Invitaciones anteriores" count={past.length}>
            {invitations(past, (i) => (
              <span className="text-muted-foreground">{i.status === 'accepted' ? 'Aceptada' : i.status === 'revoked' ? 'Anulada' : 'Vencida'}</span>
            ))}
          </Folded>
        )}

        {isAdmin && <CoachPermissionsForm initial={await getCoachPermissions()} />}
      </SettingsColumn>
    </Page>
  )
}

/** Listas que se consultan de vez en cuando: parten cerradas para no tapar al equipo. */
function Folded({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <details className="group overflow-hidden rounded-xl border bg-card">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 px-4 py-2.5 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5 [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 flex-1 text-base font-semibold">
          {title} <span className="font-normal text-subtle-foreground tabular-nums">{count}</span>
        </h2>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      {children}
    </details>
  )
}
