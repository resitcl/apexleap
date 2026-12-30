export const dynamic = "force-dynamic"

import Link from "next/link"
import { getAttendanceToday, getAttendanceHistory, getPastSessionsAttendance } from "@/lib/actions/attendance"
import { AttendanceRowActions } from "@/components/attendance/AttendanceRowActions"
import { PastSessionsList } from "@/components/attendance/PastSessionsList"
import type { SessionGroup } from "@/components/attendance/PastSessionsList"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FilterPanel } from "@/components/ui/filter-panel"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination, Segmented } from "@/components/ui/page-kit"
import { ManualCheckInButton } from "@/components/attendance/ManualCheckInButton"
import { BulkHistoricalAttendance } from "@/components/attendance/BulkHistoricalAttendance"
import { QRCheckInDisplay } from "@/components/attendance/QRCheckInDisplay"
import { ExportAttendanceButton } from "@/components/attendance/ExportAttendanceButton"
import { getAthleteNames } from "@/lib/actions/athletes"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getSchedules } from "@/lib/actions/schedules"
import { getCategories } from "@/lib/actions/categories"
import { getVenues } from "@/lib/actions/venues"
import { formatInClubZone, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"

export const metadata = { title: "Asistencia" }

interface PageProps {
  searchParams: Promise<{ tab?: string; from?: string; to?: string; page?: string; scheduleId?: string; athleteId?: string; categoryId?: string }>
}

const PAGE_SIZE = 50

/** El historial. El período avanza solo, así que la última página puede dejar de existir: se vuelve a la primera. */
async function loadHistory(filters: Parameters<typeof getAttendanceHistory>[0], asked: number) {
  const read = (page: number) => getAttendanceHistory({ ...filters, limit: PAGE_SIZE, page })
  if (asked > 1) {
    const found = await read(asked).catch(() => null)
    if (found?.records.length) return { ...found, page: asked }
  }
  return { ...(await read(1)), page: 1 }
}

export default async function AttendancePage({ searchParams }: PageProps) {
  await requireClubStaffPage()
  const params = await searchParams
  const tab        = params.tab === "sessions" || params.tab === "history" ? params.tab : "today"
  const from       = params.from       ?? ""
  const to         = params.to         ?? ""
  const page       = Math.floor(Number(params.page)) || 1
  const scheduleId = params.scheduleId ?? ""
  const athleteId  = params.athleteId  ?? ""
  const categoryId = params.categoryId ?? ""
  const filters = {
    from: from || undefined,
    to: to || undefined,
    scheduleId: scheduleId || undefined,
    athleteId: athleteId || undefined,
    categoryId: categoryId || undefined,
  }

  let todayRecords: Awaited<ReturnType<typeof getAttendanceToday>> = []
  let history: Awaited<ReturnType<typeof loadHistory>> = { records: [], total: 0, page: 1 }
  let sessionGroups: SessionGroup[] = []
  let athletes: Array<{ id: string; name: string }> = []
  let schedules: Array<{ id: string; name: string; start_time: string; end_time: string; day_of_week: number[] }> = []
  let categories: Array<{ id: string; name: string; color: string | null }> = []
  let venuesForQR: Array<{ id: string; name: string; address: string | null; qr_token: string | null; lat: number | null; lng: number | null; geofence_radius: number | null }> = []
  let failed = false

  try {
    const [today, hist, sessionsHist, athletesResult, schedulesResult, catsData, venuesData] = await Promise.all([
      getAttendanceToday({ categoryId: categoryId || undefined }),
      loadHistory(filters, page),
      tab === 'sessions'
        ? getPastSessionsAttendance({ from: from || undefined, to: to || undefined, days: 30, scheduleId: scheduleId || undefined })
        : Promise.resolve([] as SessionGroup[]),
      getAthleteNames(),
      getSchedules(),
      getCategories(true).catch(() => []),
      getVenues().catch(() => []),
    ])
    sessionGroups = sessionsHist as SessionGroup[]
    schedules = (schedulesResult as Array<{
      id: string; name: string; is_active: boolean;
      start_time: string; end_time: string; day_of_week: number[]
    }>)
      .filter((s) => s.is_active)
      .map((s) => ({
        id: s.id,
        name: s.name,
        start_time: s.start_time,
        end_time: s.end_time,
        day_of_week: Array.isArray(s.day_of_week) ? s.day_of_week : [],
      }))
    todayRecords = today
    history = hist
    athletes = athletesResult.map((a) => ({ id: a.id, name: a.name }))
    categories = catsData.map((c) => ({ id: c.id, name: c.name, color: c.color ?? null }))
    venuesForQR = (venuesData as Array<{ id: string; name: string; address: string | null; qr_token: string | null; lat: number | null; lng: number | null; geofence_radius: number | null }>)
      .filter((v) => (v as { is_active?: boolean }).is_active !== false)
      .map((v) => ({ id: v.id, name: v.name, address: v.address, qr_token: v.qr_token, lat: v.lat, lng: v.lng, geofence_radius: v.geofence_radius }))
  } catch {
    failed = true
  }

  const vocab = await getClubVocab()
  const timeZone = await getClubTimeZone()

  const validToday = todayRecords.filter((r) => r.is_valid).length
  /** Mapa `scheduleId -> athleteId[]` con quienes ya marcaron hoy en esa sesión.
   *  Permite que el botón manual evalúe duplicados por (atleta, sesión), no por atleta global. */
  const presentBySession = todayRecords.reduce<Record<string, string[]>>((acc, r) => {
    const sid = (r as { schedule_id?: string | null }).schedule_id ?? ""
    const aid = (r as { athlete_id?: string | null }).athlete_id ?? ""
    if (!sid || !aid) return acc
    if (!acc[sid]) acc[sid] = []
    if (!acc[sid].includes(aid)) acc[sid].push(aid)
    return acc
  }, {})

  /** Dirección de esta misma página con algún filtro cambiado. Lo vacío no se escribe. */
  const query = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ tab, scheduleId, athleteId, categoryId, from, to, ...patch })
    for (const [key, value] of [...q]) if (!value) q.delete(key)
    return `/dashboard/attendance?${q}`
  }
  const people = vocab.athletes.toLowerCase()
  const filtered = !!(from || to || scheduleId || athleteId)
  const time = (iso: string) => formatInClubZone(iso, { hour: "2-digit", minute: "2-digit" }, timeZone)

  return (
    <Page>
      <PageHeader
        more={
          <>
            <BulkHistoricalAttendance athletes={athletes} schedules={schedules} today={todayYmd(timeZone)} people={people} />
            {tab === "history" && (
              <ExportAttendanceButton timeZone={timeZone} filters={filters} />
            )}
          </>
        }
        actions={<ManualCheckInButton athletes={athletes} schedules={schedules} presentBySession={presentBySession} timeZone={timeZone} people={people} />}
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Segmented
          label="Vista"
          items={[
            { label: "Hoy", href: query({ tab: "today" }), active: tab === "today" },
            { label: "Por clase", href: query({ tab: "sessions" }), active: tab === "sessions" },
            { label: "Historial", href: query({ tab: "history" }), active: tab === "history" },
          ]}
        />
        {tab !== "sessions" && categories.length > 0 && (
          <FilterRow label="Categoría" className="max-md:w-screen">
            <FilterLink href={query({ categoryId: "" })} active={!categoryId}>Todas</FilterLink>
            {categories.map((cat) => (
              <FilterLink key={cat.id} href={query({ categoryId: cat.id })} active={categoryId === cat.id}>{cat.name}</FilterLink>
            ))}
          </FilterRow>
        )}
      </div>

      {failed && <Callout tone="danger">No se pudo cargar la asistencia. Vuelve a intentarlo en un momento.</Callout>}

      {tab === "today" && !failed && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="overflow-hidden rounded-xl border max-lg:order-last">
            <h2 className="px-4 py-3.5 text-base font-semibold md:px-5">
              {todayRecords.length === 0 ? "Asistencia de hoy" : `${validToday} ${validToday === 1 ? "presente" : "presentes"} hoy`}
            </h2>
            {todayRecords.length === 0 ? (
              <p className="border-t border-row px-5 py-10 text-center text-muted-foreground">Todavía no llega nadie.</p>
            ) : (
              <ul>
                {todayRecords.map((record) => {
                  const athlete = record.athletes as { name: string } | null
                  const schedule = record.schedules as { name?: string } | null
                  return (
                    <li key={record.id} className="flex items-center gap-4 border-t border-row px-4 py-2.5 md:px-5">
                      <span className="w-12 shrink-0 font-medium">{time(record.checked_in_at)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{athlete?.name ?? "Sin nombre"}</span>
                        {schedule?.name && <span className="block truncate text-muted-foreground">{schedule.name}</span>}
                      </span>
                      {!record.is_valid && <Badge variant="destructive">No válida</Badge>}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
          <QRCheckInDisplay venues={venuesForQR} people={people} />
        </div>
      )}

      {tab !== "today" && (
        <FilterPanel active={[from, to, scheduleId, athleteId].filter(Boolean).length}>
          <form method="get" action="/dashboard/attendance" className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-end">
            <input type="hidden" name="tab" value={tab} />
            {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
            {tab === "history" && (
              <label className="flex flex-col gap-1 lg:flex-1">
                <span className="text-muted-foreground">{vocab.athlete}</span>
                <select name="athleteId" defaultValue={athleteId} className="field w-full">
                  <option value="">Todos los {people}</option>
                  {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            )}
            <label className="flex flex-col gap-1 lg:flex-1">
              <span className="text-muted-foreground">Clase</span>
              <select name="scheduleId" defaultValue={scheduleId} className="field w-full">
                <option value="">Todas las clases</option>
                {schedules.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Desde</span>
              <input type="date" name="from" defaultValue={from} className="field w-full" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Hasta</span>
              <input type="date" name="to" defaultValue={to} className="field w-full" />
            </label>
            <div className="flex gap-2">
              <Button type="submit" variant="outline" className="max-lg:flex-1">Filtrar</Button>
              {filtered && (
                <Button asChild variant="ghost">
                  <Link href={query({ from: "", to: "", scheduleId: "", athleteId: "" })}>Limpiar</Link>
                </Button>
              )}
            </div>
          </form>
        </FilterPanel>
      )}

      {tab === "sessions" && !failed && (
        <div className="space-y-3">
          <p className="text-muted-foreground">
            {sessionGroups.length} {sessionGroups.length === 1 ? "clase" : "clases"} con asistencia {from || to ? "en esas fechas" : "en los últimos 30 días"}
          </p>
          <PastSessionsList groups={sessionGroups} timeZone={timeZone} />
        </div>
      )}

      {tab === "history" && !failed && (history.records.length === 0 ? (
        <EmptyState
          title="No hay asistencia en este período"
          description={filtered ? "Prueba con otras fechas o quita los filtros." : "Aquí aparecerá la asistencia de los últimos 30 días."}
        />
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border">
            {history.records.map((record) => {
              const athlete = record.athletes as { id: string; name: string } | null
              const schedule = record.schedules as { name: string } | null
              return (
                <li key={record.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-row px-4 py-2.5 not-first:border-t md:px-5">
                  <span className="min-w-0 flex-1 basis-48">
                    {athlete
                      ? <Link href={`/dashboard/athletes/${athlete.id}`} className="block truncate font-medium hover:underline">{athlete.name}</Link>
                      : <span className="font-medium">Sin nombre</span>}
                    <span className="block text-muted-foreground">
                      {formatInClubZone(record.checked_in_at, { day: "numeric", month: "short" }, timeZone)}, {time(record.checked_in_at)}
                      {schedule?.name && ` · ${schedule.name}`}
                    </span>
                  </span>
                  {!record.is_valid
                    ? <Badge variant="destructive">No válida</Badge>
                    : record.notes && <Badge variant="secondary">Justificada</Badge>}
                  <AttendanceRowActions
                    attendanceId={record.id}
                    name={athlete?.name ?? "esta persona"}
                    isValid={record.is_valid ?? false}
                    notes={record.notes as string | null}
                  />
                </li>
              )
            })}
          </ul>
          <Pagination page={history.page} pageSize={PAGE_SIZE} total={history.total} href={(n) => query({ page: String(n) })} noun="registros" />
        </>
      ))}
    </Page>
  )
}
