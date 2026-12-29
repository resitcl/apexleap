export const dynamic = "force-dynamic"

import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"
import { MemberList } from "@/components/settings/MemberList"
import { ClubMark } from "@/components/shell/ClubMark"
import { PageHeader } from "@/components/shell/PageHeader"
import { ClubActiveButton } from "@/components/super-admin/ClubActiveButton"
import { ClubNotesForm } from "@/components/super-admin/ClubNotesForm"
import { EnterClubButton } from "@/components/super-admin/EnterClubButton"
import { GiveAccessButton } from "@/components/super-admin/GiveAccessButton"
import { SaasPaymentRow } from "@/components/super-admin/SaasPaymentRow"
import { SaasPlanForm } from "@/components/super-admin/SaasPlanForm"
import { Badge } from "@/components/ui/badge"
import { Callout, DataList, FoldedPanel, Page, Panel, StatStrip } from "@/components/ui/page-kit"
import { getClubDetail, getSaasPlans, isSuperAdmin } from "@/lib/actions/super-admin"
import { formatDay, formatMoney } from "@/lib/format"
import { chileDay, saasStatus, saasUntil } from "@/lib/saas"
import { getSportVocab } from "@/lib/sport-vocab"
import { createAdminClient } from "@/lib/supabase/admin"

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
  if (!(await isSuperAdmin())) return { title: "Club" }
  const { data } = await createAdminClient().from("clubs").select("name").eq("id", (await params).id).maybeSingle()
  return { title: data?.name || "Club" }
}

const fullDate = (ymd: string) => formatDay(ymd, { day: "numeric", month: "long", year: "numeric" })

export default async function SuperAdminClubPage({ params }: Props) {
  const { id } = await params
  const [{ userId }, detail, plans] = await Promise.all([auth(), getClubDetail(id), getSaasPlans()])
  if (!detail) notFound()

  const { club, members, athletes, collected, sub, history } = detail
  const vocab = getSportVocab(club.sport_type)
  const staff = members.filter((m) => m.role !== "athlete")
  const others = members.filter((m) => m.role === "athlete")
  const listProps = { me: userId, athleteLabel: vocab.athlete, canChangeRole: true, clubId: id }

  const status = sub && saasStatus(sub.status)
  const until = sub && saasUntil(sub)

  return (
    <Page>
      <PageHeader
        back={{ href: "/super-admin", label: "Clubes" }}
        lead={<ClubMark name={club.name} logoUrl={club.logo_url} color={club.primary_color} size="md" />}
        title={club.name}
        status={!club.is_active && <Badge variant="secondary">Desactivado</Badge>}
        description={[club.sport_type, club.city, `en ApexLeap desde el ${fullDate(chileDay(club.created_at))}`].filter(Boolean).join(" · ")}
        actions={<EnterClubButton clubId={id} clubName={club.name}>Entrar al club</EnterClubButton>}
        more={<ClubActiveButton clubId={id} clubName={club.name} isActive={club.is_active} />}
      />

      {!club.is_active && (
        <Callout>
          Están cerrados su página de ingreso, la inscripción y su página web. Quienes ya son parte del club siguen entrando a su cuenta.
        </Callout>
      )}

      <StatStrip
        stats={[
          { label: `${vocab.athletes} activos`, value: athletes.active.toLocaleString("es-CL"), hint: athletes.all > athletes.active && `de ${athletes.all.toLocaleString("es-CL")} en total` },
          { label: "Cuentas", value: members.length.toLocaleString("es-CL"), hint: "Pueden entrar al club" },
          { label: "Cobrado por el club", value: formatMoney(collected), hint: "Todos sus pagos registrados" },
          {
            label: "Plan de ApexLeap",
            value: sub?.saas_plans?.name ?? "Sin plan",
            hint: status && [status.label, until && `hasta el ${formatDay(until, { day: "numeric", month: "short", year: "numeric" })}`].filter(Boolean).join(", "),
            tone: sub?.status === "past_due" ? "danger" : undefined,
          },
        ]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Cuentas del equipo" flush aside={<GiveAccessButton clubId={id} clubSlug={club.slug} athleteLabel={vocab.athlete} />}>
            {staff.length > 0
              ? <MemberList members={staff} {...listProps} />
              : <p className="px-4 pb-4 text-muted-foreground md:px-5">Nadie administra este club todavía.</p>}
          </Panel>
          {others.length > 0 && (
            <FoldedPanel title={`${vocab.athletes} con cuenta`} count={others.length}><MemberList members={others} {...listProps} /></FoldedPanel>
          )}
          <ClubNotesForm clubId={id} notes={club.notes ?? ""} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <SaasPlanForm clubId={id} plans={plans} sub={sub} />

          {history.length > 0 && (
            <Panel title="Pagos a ApexLeap" flush>
              <ul>{history.map((row) => <SaasPaymentRow key={row.id} payment={row} />)}</ul>
            </Panel>
          )}

          <Panel title="Datos del club">
            <DataList
              items={[
                { label: "Dirección en ApexLeap", value: `/${club.slug}` },
                !!club.email && { label: "Correo", value: club.email },
                !!club.phone && { label: "Teléfono", value: club.phone },
                !!(club.city || club.country) && { label: "Ciudad", value: [club.city, club.country].filter(Boolean).join(", ") },
                !!club.website && { label: "Sitio web", value: club.website },
              ]}
            />
            {club.description && <p className="mt-4 border-t border-row pt-4 text-muted-foreground">{club.description}</p>}
          </Panel>
        </div>
      </div>
    </Page>
  )
}
