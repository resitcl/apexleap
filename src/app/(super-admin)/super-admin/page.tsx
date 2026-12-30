export const dynamic = "force-dynamic"

import Link from "next/link"
import { PageHeader } from "@/components/shell/PageHeader"
import { ClubMark } from "@/components/shell/ClubMark"
import { EnterClubButton } from "@/components/super-admin/EnterClubButton"
import { ImportClubButton } from "@/components/super-admin/ImportClubButton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ListFilters } from "@/components/ui/list-filters"
import { EmptyState, Page, StatStrip } from "@/components/ui/page-kit"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getAllClubs } from "@/lib/actions/super-admin"
import { todayYmd } from "@/lib/billing-utils"
import { plural } from "@/lib/format"
import { chileDay, saasStatus } from "@/lib/saas"
import { plain } from "@/lib/search-text"

export const metadata = { title: "Clubes" }

/** Hasta aquí los clubes caben en una pantalla y un buscador estorba. */
const FEW = 10

export default async function SuperAdminClubsPage({ searchParams }: { searchParams: Promise<{ search?: string }> }) {
  const [clubs, { search = "" }] = await Promise.all([getAllClubs(), searchParams])

  if (clubs.length === 0) {
    return (
      <Page>
        <PageHeader />
        <EmptyState
          title="Todavía no hay clubes"
          description="Impórtalo desde Excel o pídele al asistente que lo cree. También aparecen aquí los que se registran solos."
          action={<ImportClubButton />}
        />
      </Page>
    )
  }

  const active = clubs.filter((c) => c.is_active)
  const off = clubs.length - active.length
  const month = todayYmd().slice(0, 7)
  const added = clubs.filter((c) => chileDay(c.created_at).startsWith(month)).length
  const late = clubs.filter((c) => c.sub?.status === "past_due").length

  const wanted = plain(search)
  const shown = wanted ? clubs.filter((c) => plain([c.name, c.sport_type, c.city].join(" ")).includes(wanted)) : clubs

  return (
    <Page>
      <PageHeader actions={<ImportClubButton />} />

      <StatStrip
        stats={[
          { label: "Clubes activos", value: active.length, hint: off > 0 && plural(off, "desactivado", "desactivados") },
          { label: "Alumnos activos", value: clubs.reduce((sum, c) => sum + c.athletes, 0).toLocaleString("es-CL"), hint: "Entre todos los clubes" },
          { label: "Clubes nuevos este mes", value: added },
          { label: "Con pago atrasado", value: late, tone: late > 0 ? "danger" : undefined, href: "/super-admin/billing" },
        ]}
      />

      {clubs.length > FEW && <ListFilters searchLabel="Nombre, deporte o ciudad" />}

      {shown.length === 0 ? (
        <EmptyState
          title="Ningún club coincide"
          action={<Button asChild variant="outline"><Link href="/super-admin">Quitar la búsqueda</Link></Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader className="max-lg:hidden">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Club</TableHead>
                <TableHead>Alumnos</TableHead>
                <TableHead>Cuentas</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead><span className="sr-only">Entrar</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((club) => {
                const plan = club.sub?.saas_plans?.name
                const status = !club.is_active
                  ? { label: "Desactivado", variant: "secondary" as const }
                  : club.sub && saasStatus(club.sub.status)
                // En celular solo se marca lo que pide atención: ahí no cabe todo.
                const alert = status && status.variant !== "success" ? status : null
                return (
                  <TableRow key={club.id}>
                    <TableCell className="w-full max-w-0 p-0">
                      <Link
                        href={`/super-admin/clubs/${club.id}`}
                        className="group/club flex items-center gap-3 py-2.5 pr-3 pl-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:pl-5"
                      >
                        <ClubMark name={club.name} logoUrl={club.logo_url} color={club.primary_color} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium group-hover/club:underline">{club.name}</span>
                          <span className="block truncate text-muted-foreground max-lg:hidden">
                            {[club.sport_type, club.city].filter(Boolean).join(" · ") || "Sin deporte ni ciudad"}
                          </span>
                          {/* Lo que en computador va en columnas. */}
                          <span className="flex items-center gap-2 lg:hidden">
                            {alert && <Badge variant={alert.variant} className="md:hidden">{alert.label}</Badge>}
                            <span className="truncate text-muted-foreground">
                              {plural(club.athletes, "alumno", "alumnos")}
                              <span className={alert ? "max-md:hidden" : undefined}> · {plan ?? "Sin plan"}</span>
                            </span>
                          </span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="tabular-nums max-lg:hidden">{club.athletes.toLocaleString("es-CL")}</TableCell>
                    <TableCell className="tabular-nums max-lg:hidden">{club.accounts.toLocaleString("es-CL")}</TableCell>
                    <TableCell className="max-lg:hidden">{plan ?? <span className="text-subtle-foreground">Sin plan</span>}</TableCell>
                    <TableCell className="max-md:hidden">{status && <Badge variant={status.variant}>{status.label}</Badge>}</TableCell>
                    <TableCell className="pr-4 pl-0 md:pr-5"><EnterClubButton clubId={club.id} clubName={club.name} variant="outline" size="sm" /></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </Page>
  )
}
