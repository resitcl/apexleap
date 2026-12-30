export const dynamic = "force-dynamic"

import type { ReactNode } from "react"
import { auth } from "@clerk/nextjs/server"
import { getTeamData } from "@/lib/actions/team"
import { getClubMembershipRole, getClubVocab, getCoachPermissions, requireClubCapabilityPage } from "@/lib/actions/club-context"
import { formatInClubZone } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, FoldedPanel, Page, Panel, rowClass } from "@/components/ui/page-kit"
import { CoachPermissionsForm } from "@/components/settings/CoachPermissionsForm"
import { MemberList } from "@/components/settings/MemberList"
import { SettingsColumn } from "@/components/settings/SettingsBlock"
import { InviteButton, RevokeInvitationButton } from "@/components/settings/TeamActions"
import { roleLabel } from "@/components/settings/team-roles"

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

  const coaches = vocab.coachPlural.toLowerCase()
  const staff = team.members.filter((m) => m.role !== 'athlete')
  const athletes = team.members.filter((m) => m.role === 'athlete')
  const pending = team.invitations.filter((i) => i.status === 'pending')
  const past = team.invitations.filter((i) => i.status !== 'pending')

  const listProps = { me: userId, vocab, canChangeRole: isAdmin }

  const invitations = (list: Team['invitations'], status: (i: Team['invitations'][number]) => ReactNode) => (
    <ul>
      {list.map((i) => (
        <li key={i.id} className={`${rowClass} border-t`}>
          <div className="min-w-0 flex-1">
            <p className="font-medium break-words">{i.email}</p>
            <p className="text-muted-foreground">
              {roleLabel(i.role, vocab)} · enviada el {formatInClubZone(i.created_at, { day: 'numeric', month: 'short', year: 'numeric' }, timeZone)}
            </p>
          </div>
          {status(i)}
        </li>
      ))}
    </ul>
  )

  return (
    <Page>
      <PageHeader actions={<InviteButton clubSlug={team.clubSlug} vocab={vocab} />} />
      <SettingsColumn>
        <Panel title={`Administradores y ${coaches}`} flush>
          {staff.length > 0 ? <MemberList members={staff} {...listProps} /> : <p className="px-4 pb-4 text-muted-foreground md:px-5">Todavía no hay administradores ni {coaches}.</p>}
        </Panel>

        {pending.length > 0 && (
          <Panel title="Invitaciones pendientes" flush>
            {invitations(pending, (i) => <RevokeInvitationButton id={i.id} email={i.email} />)}
          </Panel>
        )}

        {athletes.length > 0 && (
          <FoldedPanel title={`${vocab.athletes} con cuenta`} count={athletes.length}><MemberList members={athletes} {...listProps} /></FoldedPanel>
        )}
        {past.length > 0 && (
          <FoldedPanel title="Invitaciones anteriores" count={past.length}>
            {invitations(past, (i) => (
              <span className="text-muted-foreground">{i.status === 'accepted' ? 'Aceptada' : i.status === 'revoked' ? 'Anulada' : 'Vencida'}</span>
            ))}
          </FoldedPanel>
        )}

        {isAdmin && <CoachPermissionsForm initial={await getCoachPermissions()} coaches={coaches} />}
      </SettingsColumn>
    </Page>
  )
}
