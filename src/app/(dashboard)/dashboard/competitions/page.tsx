export const dynamic = "force-dynamic"

import Link from "next/link"
import { NewCompetitionButton } from "@/components/competitions/CompetitionForm"
import { ExportCompetitionsButton, type ExportableCompetition } from "@/components/competitions/ExportCompetitionsButton"
import { COMPETITION_STATUSES, competitionStatus, competitionType, dateRange } from "@/components/competitions/labels"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination, RowList } from "@/components/ui/page-kit"
import { getCategories } from "@/lib/actions/categories"
import { getClubMembershipRole, getClubVocab, isClubStaffRole } from "@/lib/actions/club-context"
import { getCompetitions } from "@/lib/actions/competitions"
import { getActiveSeason, getSeasons } from "@/lib/actions/seasons"
import { vocabTitle } from "@/lib/page-title"
import { competitionWords } from "@/lib/sport-vocab"

export const generateMetadata = () => vocabTitle((v) => v.competitions)

const LIMIT = 20

type Filters = {
  status?: string
  seasonId?: string
  page?: string
  // Ya no tienen botón, pero un enlace guardado con ellos sigue funcionando.
  search?: string
  type?: string
  categoryId?: string
  location?: string
  sport?: string
  sort?: string
}

type Competition = ExportableCompetition & { id: string; category_id: string | null }

async function loadCompetitions(filters: Filters) {
  const { search, type, categoryId, location, sport, sort } = filters
  // Todas: categoría, lugar y deporte se filtran aquí, y la planilla las lleva completas.
  const { competitions } = await getCompetitions({ status: filters.status, search, type, seasonId: filters.seasonId, limit: 1000 })
  let rows = competitions as Competition[]
  if (categoryId) rows = rows.filter((c) => c.category_id === categoryId)
  if (location) rows = rows.filter((c) => c.location?.toLowerCase().includes(location.toLowerCase()))
  if (sport) rows = rows.filter((c) => c.sport?.toLowerCase() === sport.toLowerCase())
  if (sort === "date_asc") rows = [...rows].sort((a, b) => a.start_date.localeCompare(b.start_date))
  if (sort === "date_desc") rows = [...rows].sort((a, b) => b.start_date.localeCompare(a.start_date))
  return rows
}

export default async function CompetitionsPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const filters = await searchParams

  const [vocab, isStaff, loaded, categories, seasons, activeSeason] = await Promise.all([
    getClubVocab(),
    getClubMembershipRole().then(isClubStaffRole).catch(() => false),
    loadCompetitions(filters).catch(() => null),
    getCategories(true).catch(() => []),
    getSeasons(true).catch(() => []),
    getActiveSeason().catch(() => null),
  ])
  const rows = loaded ?? []
  const page = Math.min(Math.max(1, Number(filters.page) || 1), Math.max(1, Math.ceil(rows.length / LIMIT)))
  const words = competitionWords(vocab)

  /** La misma vista con algo cambiado. Al filtrar vuelve a la primera página. */
  const href = (patch: Filters) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries({ ...filters, page: undefined, ...patch })) if (value) query.set(key, value)
    return `/dashboard/competitions${query.size ? `?${query}` : ""}`
  }
  const isFiltered = Object.entries(filters).some(([key, value]) => key !== "page" && value)
  const newButton = isStaff && <NewCompetitionButton seasons={seasons} activeSeasonId={activeSeason?.id ?? null} vocab={vocab} />

  return (
    <Page>
      <PageHeader
        title={isStaff && vocab.isTeamSport ? undefined : vocab.competitions}
        actions={newButton}
        more={isStaff && rows.length > 0 && <ExportCompetitionsButton competitions={rows} vocab={vocab} />}
      />

      {!loaded && <Callout tone="danger">No se pudieron cargar {words.theMany}. Recarga la página para intentarlo de nuevo.</Callout>}

      {(rows.length > 0 || isFiltered) && (
        <div className="flex flex-col gap-3">
          <FilterRow label="Estado">
            <FilterLink href={href({ status: undefined })} active={!filters.status}>Todos los estados</FilterLink>
            {COMPETITION_STATUSES.map((s) => (
              <FilterLink key={s.value} href={href({ status: s.value })} active={filters.status === s.value}>{s.label}</FilterLink>
            ))}
          </FilterRow>
          {seasons.length > 0 && (
            <FilterRow label="Temporada">
              <FilterLink href={href({ seasonId: undefined })} active={!filters.seasonId}>Todas las temporadas</FilterLink>
              {seasons.map((s) => (
                <FilterLink key={s.id} href={href({ seasonId: s.id })} active={filters.seasonId === s.id}>{s.is_active ? `${s.name} (activa)` : s.name}</FilterLink>
              ))}
            </FilterRow>
          )}
        </div>
      )}

      {loaded && rows.length === 0 && (isFiltered ? (
        <EmptyState
          title="Nada coincide con estos filtros"
          action={<Button asChild variant="outline"><Link href="/dashboard/competitions">Ver todo</Link></Button>}
        />
      ) : (
        <EmptyState
          title={`Todavía no hay ${words.many}`}
          description={isStaff
            ? `Crea ${words.a} para reunir ${vocab.isTeamSport ? "sus partidos, " : ""}sus ${vocab.rosters.toLowerCase()} y sus estadísticas.`
            : `Cuando el club anote ${words.a}, aparecerá aquí.`}
          action={newButton}
        />
      ))}

      {rows.length > 0 && (
        <RowList>
          {rows.slice((page - 1) * LIMIT, page * LIMIT).map((c) => {
            const status = competitionStatus(c.status)
            const dates = dateRange(c.start_date, c.end_date)
            const rosters = c.rosters?.length ?? 0
            return (
              <li key={c.id} className="@container relative border-row transition-colors not-first:border-t hover:bg-accent">
                <div className="flex items-start gap-3 px-4 py-3 md:px-5 @xl:items-center @xl:gap-4">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/dashboard/competitions/${c.id}`}
                      className="block truncate font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
                    >
                      {c.name}
                    </Link>
                    <p className="truncate text-muted-foreground">
                      {[competitionType(c.type), categories.find((cat) => cat.id === c.category_id)?.name, c.location].filter(Boolean).join(", ")}
                    </p>
                    <p className="text-muted-foreground @xl:hidden">{dates}</p>
                  </div>
                  <p className="w-48 shrink-0 text-muted-foreground @max-xl:hidden">{dates}</p>
                  <p className="w-32 shrink-0 text-muted-foreground @max-3xl:hidden">
                    {rosters > 0 && `${rosters} ${(rosters === 1 ? vocab.roster : vocab.rosters).toLowerCase()}`}
                  </p>
                  <div className="shrink-0 @xl:w-24"><Badge variant={status.variant}>{status.label}</Badge></div>
                </div>
              </li>
            )
          })}
        </RowList>
      )}

      {loaded && <Pagination page={page} pageSize={LIMIT} total={rows.length} href={(p) => href({ page: String(p) })} noun={words.many} />}
    </Page>
  )
}
