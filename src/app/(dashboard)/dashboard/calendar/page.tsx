export const dynamic = "force-dynamic"

import Link from "next/link"
import { Plus } from "lucide-react"
import { CalendarView, type CalendarClass, type CalendarEvent } from "@/components/calendar/CalendarView"
import { ExportSchedulesButton } from "@/components/calendar/ExportSchedulesButton"
import { ACCESS_RULES, WEEK, WEEKDAYS, dayNames, eventTypeLabel, hhmm, listOf, shortWeekday, timeRange } from "@/components/calendar/format"
import { NewEventDialog } from "@/components/calendar/NewEventDialog"
import { ReactivateScheduleButton, ScheduleRowActions } from "@/components/calendar/ScheduleActions"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Callout, EmptyState, FilterLink, FilterRow, FoldedPanel, Page, Panel, rowClass } from "@/components/ui/page-kit"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getCompetitions } from "@/lib/actions/competitions"
import { getEvents } from "@/lib/actions/events"
import { getAllMatches } from "@/lib/actions/matches"
import { getInactiveSchedules, getSchedules } from "@/lib/actions/schedules"
import { getVenues } from "@/lib/actions/venues"
import { addDaysYmd, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, plural } from "@/lib/format"
import { competitionWords } from "@/lib/sport-vocab"
import { cn } from "@/lib/utils"

export const metadata = { title: "Calendario" }

const COMPETITION_TYPES: Record<string, string> = { tournament: "Torneo", league: "Liga", friendly: "Amistoso" }

const CONFLICTS_SHOWN = 3

type Schedule = {
  id: string
  name: string
  description: string | null
  day_of_week: number[]
  start_time: string
  end_time: string
  start_date: string
  end_date: string | null
  capacity: number | null
  venue_id: string | null
  access_rule: string
  is_active: boolean
  venues: { id: string; name: string } | null
  attendance: { athletes: { name: string } | null }[]
}

interface PageProps {
  searchParams: Promise<{ venueId?: string; dow?: string }>
}

export default async function CalendarPage({ searchParams }: PageProps) {
  await requireClubStaffPage()
  const [{ venueId, dow }, vocab, timeZone] = await Promise.all([searchParams, getClubVocab(), getClubTimeZone()])
  const today = todayYmd(timeZone)

  // Si fallan las competencias, los partidos o los eventos, el calendario se muestra igual con el resto.
  const inVenue = { venueId: venueId || undefined }
  const [loaded, competitions, matches, clubEvents] = await Promise.all([
    Promise.all([getSchedules(inVenue), getVenues(), getInactiveSchedules(inVenue)]).catch(() => null),
    Promise.all([getCompetitions({ status: "active", limit: 50 }), getCompetitions({ status: "upcoming", limit: 50 })])
      .then((pages) => pages.flatMap((page) => page.competitions))
      .catch(() => []),
    getAllMatches({ from: today, to: addDaysYmd(today, 90) }).catch(() => []),
    getEvents().catch(() => []),
  ])

  const schedules = (loaded?.[0] ?? []) as unknown as Schedule[]
  const venues = loaded?.[1] ?? []
  const inactive = loaded?.[2] ?? []
  const severalVenues = venues.length > 1
  const shown = dow === undefined ? schedules : schedules.filter((s) => s.day_of_week.includes(Number(dow)))
  const conflicts = findConflicts(schedules, today)

  const classes: CalendarClass[] = schedules.map((s) => ({
    kind: "class",
    id: s.id,
    title: s.name,
    start: hhmm(s.start_time),
    end: hhmm(s.end_time),
    details: s.venues && severalVenues ? [s.venues.name] : [],
    href: `/dashboard/calendar/${s.id}`,
    days: s.day_of_week,
    from: s.start_date,
    until: s.end_date,
  }))

  const until = (start: string, end: string | null) =>
    end && end > start ? `hasta el ${formatDay(end, { day: "numeric", month: "long" })}` : ""
  const events: CalendarEvent[] = [
    ...competitions.filter((c) => c.start_date >= today).map((c): CalendarEvent => ({
      kind: "competition",
      id: c.id,
      title: c.name,
      date: c.start_date,
      start: "",
      end: "",
      details: [COMPETITION_TYPES[c.type] ?? "Campeonato", until(c.start_date, c.end_date)].filter(Boolean),
      href: `/dashboard/competitions/${c.id}`,
    })),
    ...matches.map((m): CalendarEvent => ({
      kind: "match",
      id: m.id,
      title: m.opponent ? `Partido con ${m.opponent}` : "Partido",
      date: m.match_date,
      start: hhmm(m.match_time),
      end: "",
      details: [m.is_home ? "Local" : "Visita", m.location, m.competitions?.name].filter(Boolean),
      href: m.competitions ? `/dashboard/competitions/${m.competitions.id}` : `/dashboard/matches/${m.id}`,
    })),
    ...clubEvents.filter((e) => (e.end_date ?? e.event_date) >= today).map((e): CalendarEvent => ({
      kind: e.event_type === "tournament" ? "competition" : "event",
      id: e.id,
      title: e.name,
      date: e.event_date,
      until: e.end_date ?? undefined,
      start: hhmm(e.start_time),
      end: hhmm(e.end_time),
      details: [eventTypeLabel(e.event_type), e.location, until(e.event_date, e.end_date)].filter(Boolean),
      description: e.description,
    })),
  ]

  const filterHref = (changes: { venueId?: string; dow?: string }) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries({ venueId, dow, ...changes })) if (value) query.set(key, value)
    return query.size > 0 ? `/dashboard/calendar?${query}` : "/dashboard/calendar"
  }

  const isNew = !!loaded && !venueId && schedules.length === 0 && inactive.length === 0 && events.length === 0
  const newClass = <Button asChild><Link href="/dashboard/calendar/new"><Plus />Nueva clase</Link></Button>

  return (
    <Page>
      <PageHeader
        more={
          <>
            <NewEventDialog today={today} people={vocab.athletes.toLowerCase()} />
            {schedules.length > 0 && (
              <ExportSchedulesButton today={today} schedules={schedules.map((s) => ({ ...s, venue: s.venues?.name ?? null }))} />
            )}
          </>
        }
        actions={!isNew && newClass}
      />

      {!loaded && <Callout tone="danger">No se pudieron cargar las clases. Actualiza la página para intentarlo de nuevo.</Callout>}

      {isNew ? (
        <EmptyState
          title="Aún no hay clases"
          description={`Crea la primera con sus días y su horario. Tus ${vocab.athletes.toLowerCase()} la verán en su portal y podrán marcar asistencia.`}
          action={newClass}
        />
      ) : (
        <>
          {severalVenues && (
            <FilterRow label="Sede">
              <FilterLink href={filterHref({ venueId: undefined })} active={!venueId}>Todas las sedes</FilterLink>
              {venues.map((v) => (
                <FilterLink key={v.id} href={filterHref({ venueId: v.id })} active={venueId === v.id}>{v.name}</FilterLink>
              ))}
            </FilterRow>
          )}

          {conflicts.length > 0 && (
            <Callout>
              <ul className="space-y-1">
                {conflicts.slice(0, CONFLICTS_SHOWN).map(({ a, b, days }) => (
                  <li key={a.id + b.id}>
                    <EditLink schedule={a} /> y <EditLink schedule={b} /> se topan{" "}
                    {listOf(days.map((d) => `los ${WEEKDAYS[d]}${d === 0 || d === 6 ? "s" : ""}`))} de{" "}
                    {hhmm(a.start_time > b.start_time ? a.start_time : b.start_time)} a{" "}
                    {hhmm(a.end_time < b.end_time ? a.end_time : b.end_time)}
                    {a.venues && severalVenues && ` en ${a.venues.name}`}.
                  </li>
                ))}
              </ul>
              <p className="mt-1">
                {conflicts.length > CONFLICTS_SHOWN && `Y ${conflicts.length - CONFLICTS_SHOWN} más. `}
                Elige una para cambiarle el horario o la sede.
              </p>
            </Callout>
          )}

          <CalendarView today={today} competition={competitionWords(vocab)} classes={classes} events={events} />

          {loaded && (
            <Panel flush title="Clases de la semana">
              {(schedules.length > 1 || dow !== undefined) && (
                <FilterRow label="Día" className="px-5 pb-3 max-md:mx-0 md:px-6">
                  <FilterLink href={filterHref({ dow: undefined })} active={dow === undefined}>Todas</FilterLink>
                  {WEEK.map((day) => (
                    <FilterLink key={day} href={filterHref({ dow: String(day) })} active={dow === String(day)}>{shortWeekday(day)}</FilterLink>
                  ))}
                </FilterRow>
              )}
              {shown.length > 0 ? (
                <ul>
                  {shown.map((s) => (
                    <li key={s.id} className="relative flex items-center gap-4 border-t border-row px-5 py-2.5 transition-colors hover:bg-accent md:px-6">
                      <div className="w-14 shrink-0 tabular-nums md:w-24">
                        <p className="font-medium">{hhmm(s.start_time)}</p>
                        <p className="text-muted-foreground">a {hhmm(s.end_time)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/dashboard/calendar/${s.id}`}
                            className="min-w-0 font-medium break-words outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
                          >
                            {s.name}
                          </Link>
                          {s.end_date && s.end_date < today && <Badge variant="secondary">Terminada</Badge>}
                        </div>
                        <p className="text-muted-foreground">
                          {[
                            dayNames(s.day_of_week),
                            s.venues ? severalVenues && s.venues.name : "Sin sede",
                            s.capacity && plural(s.capacity, "cupo", "cupos"),
                            s.access_rule !== "subscription" && ACCESS_RULES[s.access_rule],
                            s.start_date > today && `desde el ${formatDay(s.start_date, { day: "numeric", month: "long" })}`,
                            s.end_date && s.end_date >= today && `hasta el ${formatDay(s.end_date, { day: "numeric", month: "long", year: "numeric" })}`,
                          ].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="relative -mr-2"><ScheduleRowActions scheduleId={s.id} name={s.name} /></div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-t border-row px-5 py-4 text-muted-foreground md:px-6">
                  {dow !== undefined ? "No hay clases ese día." : venueId ? "No hay clases en esta sede."
                    : inactive.length > 0 ? "No hay clases activas." : "Aún no hay clases."}
                </p>
              )}
            </Panel>
          )}

          {inactive.length > 0 && (
            <FoldedPanel title="Clases desactivadas" count={inactive.length}>
              <ul>
                {inactive.map((s) => (
                  <li key={s.id} className={cn(rowClass, "border-t")}>
                    <div className="min-w-0 flex-1 basis-48">
                      <Link
                        href={`/dashboard/calendar/${s.id}`}
                        className="rounded-sm font-medium break-words outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        {s.name}
                      </Link>
                      <p className="text-muted-foreground">
                        {[dayNames(s.day_of_week), timeRange(s.start_time, s.end_time), severalVenues && s.venue].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <ReactivateScheduleButton inRow scheduleId={s.id} name={s.name} />
                  </li>
                ))}
              </ul>
            </FoldedPanel>
          )}
        </>
      )}
    </Page>
  )
}

function EditLink({ schedule }: { schedule: Schedule }) {
  return (
    <Link href={`/dashboard/calendar/${schedule.id}/edit`} className="rounded-sm font-medium underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {schedule.name}
    </Link>
  )
}

/** Pares de clases que se topan de verdad: mismo día y hora, en la misma sede y con períodos que coinciden. */
function findConflicts(schedules: Schedule[], today: string) {
  const current = schedules.filter((s) => !s.end_date || s.end_date >= today)
  return current.flatMap((a, i) => current.slice(i + 1).flatMap((b) => {
    const days = WEEK.filter((d) => a.day_of_week.includes(d) && b.day_of_week.includes(d))
    const sameTime = a.start_time < b.end_time && b.start_time < a.end_time
    const samePeriod = (!a.end_date || b.start_date <= a.end_date) && (!b.end_date || a.start_date <= b.end_date)
    return days.length > 0 && a.venue_id === b.venue_id && sameTime && samePeriod ? [{ a, b, days }] : []
  }))
}
