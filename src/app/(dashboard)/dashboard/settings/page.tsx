export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { getClubSettings } from "@/lib/actions/settings"
import { getClubMembershipRole, getClubVocab, getCoachPermissions, requireClubStaffPage } from "@/lib/actions/club-context"
import { getCategories, type ClubCategory } from "@/lib/actions/categories"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Callout, EmptyState, Page, Panel, RowList, rowClass } from "@/components/ui/page-kit"
import { AutoTemplatesForm } from "@/components/settings/AutoTemplatesForm"
import { BankInfoForm } from "@/components/settings/BankInfoForm"
import { CategoryActions, NewCategoryButton } from "@/components/settings/CategoryForm"
import { ClubSettingsForm } from "@/components/settings/ClubSettingsForm"
import { DeleteClubButton } from "@/components/settings/DeleteClubButton"
import { SettingsColumn } from "@/components/settings/SettingsBlock"
import type { PaymentSettings } from "@/components/settings/payment-methods"

const GENERAL = "/dashboard/settings?tab=general"
const ADMIN_TABS = ["payments", "templates"]

interface PageProps {
  searchParams: Promise<{ tab?: string }>
}

const TAB_TITLES: Record<string, string> = { categories: "Categorías", payments: "Medios de pago", templates: "Correos" }

export async function generateMetadata({ searchParams }: PageProps) {
  return { title: TAB_TITLES[(await searchParams).tab ?? ""] ?? "Configuración" }
}

/** General, Categorías, Medios de pago y Correos. Las demás pestañas de Configuración tienen su propia página. */
export default async function SettingsPage({ searchParams }: PageProps) {
  await requireClubStaffPage()

  const { tab } = await searchParams
  const role = await getClubMembershipRole().catch(() => "athlete")
  const isAdmin = role === "admin" || role === "admin_athlete"

  // Direcciones de antes, que pueden estar guardadas o en un enlace.
  if (tab === "coaches") redirect(isAdmin ? "/dashboard/settings/team" : GENERAL)
  if (tab === "seasons") redirect("/dashboard/settings/seasons")
  if (tab && ADMIN_TABS.includes(tab) && !isAdmin) redirect(GENERAL)

  if (tab === "categories") return <CategoriesTab />

  let club
  try {
    club = await getClubSettings()
  } catch {
    return (
      <Page>
        <PageHeader title="Configuración" />
        <EmptyState title="No se pudo cargar la configuración" description="Vuelve a intentarlo en un momento." />
      </Page>
    )
  }
  const settings = (club.settings ?? {}) as {
    payment_settings?: Partial<PaymentSettings>
    auto_templates?: Record<string, unknown>
    use_brand_primary_for_ui?: boolean
  }

  if (tab === "payments") {
    return (
      <Page>
        <PageHeader />
        <SettingsColumn>
          <BankInfoForm defaultValues={settings.payment_settings} />
        </SettingsColumn>
      </Page>
    )
  }

  if (tab === "templates") {
    return (
      <Page>
        <PageHeader />
        <SettingsColumn>
          <AutoTemplatesForm
            defaultValues={settings.auto_templates}
            remindersEnabled={settings.payment_settings?.reminders_enabled === true}
          />
        </SettingsColumn>
      </Page>
    )
  }

  const canEdit = isAdmin || (await getCoachPermissions().catch(() => null))?.club_config
  const { name, slug, description, sport_type, logo_url, primary_color, country, city, address, phone, email, website, timezone } = club
  const editable = {
    name, slug, description, sport_type, logo_url, primary_color, country, city, address, phone, email, website, timezone,
    settings: { use_brand_primary_for_ui: settings.use_brand_primary_for_ui },
  }
  return (
    <Page>
      {/* Con título propio: a quien no puede editar esto, el menú no le muestra la sección. */}
      <PageHeader title="Configuración" />
      {canEdit ? (
        <SettingsColumn>
          <ClubSettingsForm club={editable} canUploadLogo={isAdmin} />
          {role === "admin" && (
            <Panel title={`Eliminar ${club.name}`}>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <p className="min-w-0 flex-1 basis-64 text-muted-foreground">Borra todos sus datos para siempre.</p>
                <DeleteClubButton clubName={club.name} athletesLabel={(await getClubVocab()).athletes} />
              </div>
            </Panel>
          )}
        </SettingsColumn>
      ) : (
        <EmptyState title="Sin acceso" description="Solo los administradores pueden cambiar estos datos." />
      )}
    </Page>
  )
}

async function CategoriesTab() {
  const categories = await getCategories().catch((): ClubCategory[] | null => null)
  const newCategory = <NewCategoryButton order={categories?.length ?? 0} />

  return (
    <Page>
      <PageHeader actions={!!categories?.length && newCategory} />
      {!categories ? (
        <Callout tone="danger">No se pudieron cargar las categorías. Actualiza la página para intentarlo de nuevo.</Callout>
      ) : categories.length === 0 ? (
        <EmptyState
          title="Todavía no hay categorías"
          description="Agrupan a las personas por edad o nivel, por ejemplo Sub-12 o Adultos. Con ellas filtras la lista y le escribes a un solo grupo."
          action={newCategory}
        />
      ) : (
        <RowList>
          {categories.map((c) => (
            <li key={c.id} className={rowClass}>
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full border border-subtle-foreground"
                style={c.color ? { backgroundColor: c.color, borderColor: c.color } : undefined}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 className="min-w-0 font-medium break-words">{c.name}</h2>
                  {!c.is_active && <Badge variant="secondary">Inactiva</Badge>}
                </div>
                {c.description && <p className="break-words text-muted-foreground">{c.description}</p>}
              </div>
              <CategoryActions category={c} />
            </li>
          ))}
        </RowList>
      )}
    </Page>
  )
}
