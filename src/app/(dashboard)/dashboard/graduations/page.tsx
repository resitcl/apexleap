export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { Belt } from "@/components/athlete/belt-visual"
import { capitalize } from "@/components/graduations/BeltGoals"
import { GraduateButton } from "@/components/graduations/GraduateButton"
import { ProgressionButton } from "@/components/graduations/ProgressionButton"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Meter, Page, Pagination } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getClubSportType, requireClubStaffPage } from "@/lib/actions/club-context"
import { isBjj, rankName, stepName } from "@/lib/belt-progression"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay } from "@/lib/format"
import { getClubProgression, getGraduationList, isAlmostReady, isReady, type GraduationRow } from "@/lib/graduations"
import { plain } from "@/lib/search-text"

export const metadata = { title: "Graduaciones" }

const PAGE_SIZE = 25

const VIEWS = {
  listos: { label: "Listos", has: isReady },
  cerca: { label: "Les falta poco", has: isAlmostReady },
  "sin-cinturon": { label: "Sin cinturón registrado", has: (row: GraduationRow) => !row.rank },
}
type View = keyof typeof VIEWS

type Params = { ver?: string; search?: string; page?: string }

function hrefWith(params: Params) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value) as [string, string][]).toString()
  return `/dashboard/graduations${query && `?${query}`}`
}

export default async function GraduationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireClubStaffPage()
  if (!isBjj(await getClubSportType())) redirect("/dashboard/athletes")

  const [params, { settings, isSet }, everyone, timeZone] = await Promise.all([
    searchParams,
    getClubProgression(),
    getGraduationList().catch((err) => {
      console.error("[graduaciones] no se pudo cargar la lista:", err)
      return null
    }),
    getClubTimeZone(),
  ])
  const today = todayYmd(timeZone)
  const configure = <ProgressionButton settings={settings} isSet={isSet} today={today} />

  if (!everyone) {
    return (
      <Page>
        <PageHeader actions={configure} />
        <Callout tone="danger" action={<Button asChild variant="outline"><Link href="/dashboard/graduations">Reintentar</Link></Button>}>
          No pudimos cargar los cinturones.
        </Callout>
      </Page>
    )
  }

  const view = params.ver && params.ver in VIEWS ? (params.ver as View) : null
  const search = params.search?.trim() ?? ""
  const found = everyone.filter((row) => plain(row.name).includes(plain(search)))
  const rows = view ? found.filter(VIEWS[view].has) : found
  const page = Math.min(Math.max(1, Math.floor(Number(params.page) || 1)), Math.max(1, Math.ceil(rows.length / PAGE_SIZE)))
  const candidates = everyone.flatMap(({ id, name, progress }) =>
    progress && (progress.ready || progress.isNear) ? [{ id, name, next: progress.next, ready: progress.ready }] : [])

  return (
    <Page>
      <PageHeader
        mobileActions="full"
        actions={<>{isSet && configure}{candidates.length > 0 && <GraduateButton candidates={candidates} today={today} />}</>}
      />

      {!isSet && (
        <Callout tone="info" action={<span className="text-foreground"><ProgressionButton settings={settings} isSet={false} today={today} label="Revisar clases" /></span>}>
          <strong className="font-semibold">Tus alumnos todavía no ven su progreso.</strong>{" "}
          Estos son valores de partida: revisa cuántas clases pide cada grado y guárdalas.
        </Callout>
      )}

      {everyone.length === 0 ? (
        <EmptyState
          title="Todavía no hay alumnos activos"
          description="Aquí verás cuántas clases le faltan a cada uno para su próximo grado y su próximo cinturón."
          action={<Button asChild><Link href="/dashboard/athletes/new">Nuevo alumno</Link></Button>}
        />
      ) : (
        <>
          <ListFilters
            searchLabel="Nombre"
            chips={
              <FilterRow label="Mostrar">
                <FilterLink href={hrefWith({ search })} active={!view} count={found.length}>Todos</FilterLink>
                {(Object.keys(VIEWS) as View[]).map((key) => {
                  const count = found.filter(VIEWS[key].has).length
                  // A quién le falta el cinturón solo importa mientras quede alguien.
                  if (key === "sin-cinturon" && count === 0 && view !== key) return null
                  return <FilterLink key={key} href={hrefWith({ ver: key, search })} active={view === key} count={count}>{VIEWS[key].label}</FilterLink>
                })}
              </FilterRow>
            }
          />

          {rows.length === 0 ? (
            <EmptyState
              title={search ? "Nadie coincide" : view === "listos" ? "Nadie ha cumplido sus clases todavía" : "No hay nadie aquí"}
              action={<Button asChild variant="outline"><Link href="/dashboard/graduations">Ver a todos</Link></Button>}
            />
          ) : (
            <>
              <div className="overflow-hidden rounded-xl border">
                <Table className="max-md:block">
                  <TableHeader className="max-md:hidden">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-5">Alumno</TableHead>
                      <TableHead>Cinturón</TableHead>
                      <TableHead>Próximo paso</TableHead>
                      <TableHead>Clases</TableHead>
                      <TableHead className="pr-5">Se graduó</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="max-md:block">
                    {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => <StudentRow key={row.id} row={row} today={today} />)}
                  </TableBody>
                </Table>
              </div>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={rows.length}
                href={(n) => hrefWith({ ver: view ?? undefined, search, page: String(n) })}
                noun="alumnos"
              />
            </>
          )}
        </>
      )}
    </Page>
  )
}

/** En celular la fila completa abre la ficha, igual que en la lista de alumnos. */
function StudentRow({ row, today }: { row: GraduationRow; today: string }) {
  const { name, photoUrl, rank, progress, graduatedOn } = row
  const next = progress && capitalize(stepName(progress.next))
  const sameYear = graduatedOn?.slice(0, 4) === today.slice(0, 4)

  return (
    <TableRow className="max-md:relative max-md:flex max-md:min-h-17 max-md:items-center max-md:gap-3 max-md:px-4 max-md:py-3">
      <TableCell className="max-md:min-w-0 max-md:flex-1 max-md:p-0 md:max-w-80 md:pl-5">
        <Link
          href={`/dashboard/athletes/${row.id}`}
          className="group flex min-w-0 items-center gap-3 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:after:absolute max-md:after:inset-0"
        >
          <PersonAvatar name={name} photoUrl={photoUrl} className="max-md:hidden" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-3 md:contents">
              <span className="min-w-0 flex-1 truncate font-medium group-hover:underline">{name}</span>
              {rank && <span className="md:hidden"><Belt {...rank} small label={`Cinturón ${rankName(rank).toLowerCase()}`} /></span>}
            </span>
            <span className="mt-1.5 flex items-center justify-between gap-3 text-muted-foreground md:hidden">
              <span className="truncate">{next ?? (rank ? rankName(rank) : "Falta registrar su cinturón")}</span>
              {progress && <ProgressText progress={progress} />}
            </span>
            {progress && !progress.ready && <ProgressMeter progress={progress} className="mt-2 md:hidden" />}
          </span>
        </Link>
      </TableCell>
      <TableCell className="max-md:hidden">
        {rank
          ? <span className="flex items-center gap-2.5"><Belt {...rank} small />{rankName(rank)}</span>
          : <span className="text-subtle-foreground">Sin registrar</span>}
      </TableCell>
      <TableCell className="max-md:hidden">{next}</TableCell>
      <TableCell className="max-md:hidden">
        {progress && (
          <span className="flex items-center gap-3">
            {!progress.ready && <ProgressMeter progress={progress} className="w-20" />}
            <ProgressText progress={progress} />
          </span>
        )}
      </TableCell>
      <TableCell className="pr-5 text-muted-foreground tabular-nums max-md:hidden">
        {graduatedOn && formatDay(graduatedOn, { day: "numeric", month: "short", ...(!sameYear && { year: "numeric" }) })}
      </TableCell>
    </TableRow>
  )
}

type Progress = NonNullable<GraduationRow["progress"]>

function ProgressText({ progress }: { progress: Progress }) {
  const { next, ready, waitsForAge } = progress
  if (ready) return <Badge variant="success">Listo</Badge>
  if (waitsForAge) return <span className="shrink-0 text-muted-foreground">Desde los {waitsForAge} años</span>
  return <span className="shrink-0 text-muted-foreground tabular-nums">{next.done} de {next.total}</span>
}

function ProgressMeter({ progress: { next }, className }: { progress: Progress; className?: string }) {
  return <Meter value={(next.done / next.total) * 100} label={`${next.done} de ${next.total} clases`} className={className} />
}
