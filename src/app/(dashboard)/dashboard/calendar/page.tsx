export const dynamic = "force-dynamic"

import Link from "next/link"
import { getSchedules } from "@/lib/actions/schedules"
import { getVenues } from "@/lib/actions/venues"
import { getCompetitions } from "@/lib/actions/competitions"
import { getAllMatches } from "@/lib/actions/matches"
import { getEvents } from "@/lib/actions/events"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Plus, Clock, MapPin, Users, Pencil, AlertCircle, Trophy, Swords, Calendar as CalendarIcon, CalendarPlus } from "lucide-react"
import { DeleteScheduleButton } from "@/components/calendar/DeleteScheduleButton"
import { ExportSchedulesButton } from "@/components/calendar/ExportSchedulesButton"
import { CalendarView } from "@/components/calendar/CalendarView"
import { NewEventDialog } from "@/components/calendar/NewEventDialog"

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const DAY_COLORS = [
  "bg-red-100 text-red-700",
  "bg-blue-100 text-blue-700",
  "bg-green-100 text-green-700",
  "bg-yellow-100 text-yellow-700",
  "bg-purple-100 text-purple-700",
  "bg-orange-100 text-orange-700",
  "bg-pink-100 text-pink-700",
]

interface PageProps {
  searchParams: Promise<{ venueId?: string; dow?: string }>
}

export default async function CalendarPage({ searchParams }: PageProps) {
  const { venueId, dow } = await searchParams
  let schedules: Awaited<ReturnType<typeof getSchedules>> = []
  let venues: { id: string; name: string }[] = []
  let competitions: { id: string; name: string; start_date: string; end_date: string | null; type: string; status: string }[] = []
  let matches: { id: string; opponent: string | null; match_date: string; match_time: string | null; location: string | null; is_home: boolean; status: string; competitions: { id: string; name: string } | null }[] = []
  let error: string | null = null

  const todayStr = new Date().toISOString().split('T')[0]
  const in90Days = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

  try {
    const [s, v] = await Promise.all([
      getSchedules({ venueId: venueId || undefined }),
      getVenues(),
    ])
    schedules = s
    venues = v.map((v) => ({ id: v.id, name: v.name }))
  } catch (e) {
    error = e instanceof Error ? e.message : "Error al cargar horarios"
  }

  try {
    const { competitions: comps } = await getCompetitions({ status: 'active', limit: 50 })
    const upcoming = await getCompetitions({ status: 'upcoming', limit: 50 })
    competitions = [...comps, ...upcoming.competitions].map((c) => ({
      id: c.id,
      name: c.name,
      start_date: c.start_date,
      end_date: c.end_date ?? null,
      type: c.type,
      status: c.status,
    }))
  } catch { /* tabla puede no existir aún */ }

  try {
    const m = await getAllMatches({ from: todayStr, to: in90Days })
    matches = m.map((m) => ({
      id: m.id,
      opponent: m.opponent ?? null,
      match_date: m.match_date,
      match_time: (m as { match_time?: string | null }).match_time ?? null,
      location: m.location ?? null,
      is_home: m.is_home,
      status: m.status,
      competitions: (m.competitions as { id: string; name: string } | null) ?? null,
    }))
  } catch { /* tabla matches puede no existir aún */ }

  // Fetch custom events (tournaments, seminars, etc.)
  let clubEvents: { id: string; name: string; description: string | null; event_type: string; event_date: string; end_date: string | null; start_time: string | null; end_time: string | null; location: string | null }[] = []
  try {
    clubEvents = (await getEvents()).map((e) => ({
      id: e.id,
      name: e.name,
      description: e.description ?? null,
      event_type: e.event_type,
      event_date: e.event_date,
      end_date: e.end_date ?? null,
      start_time: e.start_time ?? null,
      end_time: e.end_time ?? null,
      location: e.location ?? null,
    }))
  } catch { /* tabla puede no existir aún */ }

  // Unified upcoming events (competitions + matches + custom events) for the next 90 days
  type CalEvent =
    | { kind: 'competition'; id: string; name: string; date: string; endDate: string | null; type: string; status: string }
    | { kind: 'match'; id: string; opponent: string; date: string; time: string | null; location: string | null; is_home: boolean; status: string; competitionName: string | null; competitionId: string | null }
    | { kind: 'event'; id: string; name: string; date: string; location: string | null; event_type: string; start_time: string | null; end_time: string | null; description: string | null }

  const upcomingEvents: CalEvent[] = [
    ...competitions
      .filter((c) => c.start_date >= todayStr)
      .map((c): CalEvent => ({
        kind: 'competition',
        id: c.id,
        name: c.name,
        date: c.start_date,
        endDate: c.end_date,
        type: c.type,
        status: c.status,
      })),
    ...matches.map((m): CalEvent => ({
      kind: 'match',
      id: m.id,
      opponent: m.opponent ?? 'Rival',
      date: m.match_date,
      time: m.match_time ? m.match_time.slice(0, 5) : null,
      location: m.location,
      is_home: m.is_home,
      status: m.status,
      competitionName: m.competitions?.name ?? null,
      competitionId: m.competitions?.id ?? null,
    })),
    ...clubEvents
      .filter((e) => e.event_date >= todayStr)
      .map((e): CalEvent => ({
        kind: 'event',
        id: e.id,
        name: e.name,
        date: e.event_date,
        location: e.location,
        event_type: e.event_type,
        start_time: e.start_time,
        end_time: e.end_time,
        description: e.description,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date))

  const filteredSchedules = dow !== undefined
    ? schedules.filter((s) => (s.day_of_week as number[]).includes(Number(dow)))
    : schedules

  // Group by day_of_week, sorted by start_time
  const byDay: Record<number, typeof schedules> = {}
  for (const s of filteredSchedules) {
    const days = s.day_of_week as number[]
    for (const d of days) {
      if (!byDay[d]) byDay[d] = []
      byDay[d].push(s)
    }
  }
  for (const d in byDay) {
    byDay[d] = byDay[d].sort((a, b) => a.start_time.localeCompare(b.start_time))
  }

  const todayDow = new Date().getDay()
  const todaySessions = (byDay[todayDow] ?? []).filter((s) => s.is_active)

  const totalAttendancesAllTime = schedules.reduce((sum, s) => sum + ((s.attendance as unknown[])?.length ?? 0), 0)

  // Today occupation: sessions with capacity → sum today's check-ins vs total capacity
  const todayOccupation = todaySessions.reduce((acc, s) => {
    if (!s.capacity) return acc
    const todayCheckIns = ((s.attendance as Array<{ id: string; checked_in_at: string }> | null) ?? [])
      .filter((a) => a.checked_in_at?.startsWith(todayStr)).length
    return { checkins: acc.checkins + todayCheckIns, capacity: acc.capacity + s.capacity }
  }, { checkins: 0, capacity: 0 })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Calendario</h1>
          <p className="text-muted-foreground">
            {schedules.length} sesiones configuradas
            {totalAttendancesAllTime > 0 && (
              <span className="ml-2 text-primary font-medium">· {totalAttendancesAllTime.toLocaleString('es-CL')} check-ins totales</span>
            )}
            {(() => {
              const activeSessions = schedules.filter((s) => s.is_active)
              if (activeSessions.length === 0 || totalAttendancesAllTime === 0) return null
              const avg = Math.round(totalAttendancesAllTime / activeSessions.length)
              return <span className="ml-2 text-muted-foreground/70">· ~{avg} check-ins/sesión</span>
            })()}
            {(() => {
              const inactive = schedules.filter((s) => !s.is_active).length
              return inactive > 0 ? (
                <span className="ml-2 text-yellow-600 font-medium">· {inactive} {inactive === 1 ? 'sesión' : 'sesiones'} inactiva{inactive !== 1 ? 's' : ''}</span>
              ) : null
            })()}
            {todayOccupation.capacity > 0 && (() => {
              const pct = Math.round((todayOccupation.checkins / todayOccupation.capacity) * 100)
              const color = pct >= 80 ? 'text-red-600' : pct >= 50 ? 'text-yellow-600' : 'text-green-600'
              return <span className={`ml-2 font-medium ${color}`}>· Hoy {pct}% ocupado ({todayOccupation.checkins}/{todayOccupation.capacity})</span>
            })()}
            {(() => {
              const nowMins = new Date().getHours() * 60 + new Date().getMinutes()
              const next = todaySessions
                .filter((s) => s.start_time)
                .map((s) => {
                  const [h, m] = s.start_time.split(':').map(Number)
                  return { ...s, startMins: h * 60 + m }
                })
                .filter((s) => s.startMins > nowMins)
                .sort((a, b) => a.startMins - b.startMins)[0]
              return next ? (
                <span className="ml-2 text-primary font-medium">· Próxima: {next.name} {next.start_time.slice(0,5)}</span>
              ) : null
            })()}
            {todaySessions.length > 0 && (() => {
              const earliest = todaySessions
                .filter((s) => s.start_time)
                .slice().sort((a, b) => a.start_time.localeCompare(b.start_time))[0]
              return earliest ? (
                <span className="ml-2 text-muted-foreground/70">· Hoy desde {earliest.start_time.slice(0, 5)}</span>
              ) : null
            })()}
            {(() => {
              const withTimes = schedules.filter((s) => s.is_active && s.start_time && s.end_time)
              if (withTimes.length === 0) return null
              const avgMins = withTimes.reduce((sum, s) => {
                const [sh, sm] = s.start_time.split(':').map(Number)
                const [eh, em] = s.end_time!.split(':').map(Number)
                return sum + (eh * 60 + em) - (sh * 60 + sm)
              }, 0) / withTimes.length
              return <span className="ml-2 text-muted-foreground/60">· {Math.round(avgMins)} min promedio</span>
            })()}
          </p>
        </div>
        <div className="flex gap-2">
          <ExportSchedulesButton schedules={schedules.map((s) => ({
            ...s,
            day_of_week: s.day_of_week as number[],
          }))} />
          <NewEventDialog />
          <Link href="/dashboard/calendar/new">
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              Nueva Sesión
            </Button>
          </Link>
        </div>
      </div>

      {/* Monthly Calendar View */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarIcon className="w-4 h-4" />
            Vista Mensual
          </CardTitle>
        </CardHeader>
        <CardContent>
          <CalendarView 
            schedules={schedules.map(s => ({
              id: s.id,
              name: s.name,
              day_of_week: s.day_of_week as number[],
              start_time: s.start_time,
              end_time: s.end_time,
              is_active: s.is_active,
              venue: s.venues as { id: string; name: string } | null,
            }))}
            events={upcomingEvents.map(ev => {
              if (ev.kind === 'competition') return {
                kind: 'competition' as const,
                id: ev.id,
                name: ev.name,
                date: ev.date,
              }
              if (ev.kind === 'event') return {
                kind: 'event' as const,
                id: ev.id,
                name: ev.name,
                date: ev.date,
                location: ev.location,
                event_type: ev.event_type,
                start_time: ev.start_time,
                end_time: ev.end_time,
                description: ev.description,
              }
              return {
                kind: 'match' as const,
                id: ev.id,
                opponent: ev.opponent,
                date: ev.date,
                time: ev.time,
                location: ev.location,
                is_home: ev.is_home,
                competitionId: ev.competitionId,
              }
            })}
          />
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-xs text-muted-foreground font-medium">Día:</span>
        <Link href={`/dashboard/calendar${venueId ? `?venueId=${venueId}` : ''}`}>
          <button className={`h-7 px-2.5 rounded-md border text-xs font-medium transition-colors ${
            dow === undefined ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-input hover:bg-accent'
          }`}>Todos</button>
        </Link>
        {DAYS.map((label, d) => (
          <Link key={d} href={`/dashboard/calendar?${new URLSearchParams({ ...(venueId ? { venueId } : {}), dow: String(d) }).toString()}`}>
            <button className={`h-7 px-2.5 rounded-md border text-xs font-medium transition-colors ${
              dow === String(d) ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-input hover:bg-accent'
            }`}>{label}</button>
          </Link>
        ))}
      </div>

      {venues.length > 0 && (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs text-muted-foreground font-medium">Sede:</span>
          <Link href="/dashboard/calendar">
            <button className={`h-7 px-2.5 rounded-md border text-xs font-medium transition-colors ${
              !venueId ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-input hover:bg-accent'
            }`}>Todas</button>
          </Link>
          {venues.map((v) => (
            <Link key={v.id} href={`/dashboard/calendar?venueId=${v.id}`}>
              <button className={`h-7 px-2.5 rounded-md border text-xs font-medium transition-colors ${
                venueId === v.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-input hover:bg-accent'
              }`}>{v.name}</button>
            </Link>
          ))}
        </div>
      )}

      {(() => {
        const active = schedules.filter((s) => s.is_active)
        const overlaps: string[] = []
        for (let i = 0; i < active.length; i++) {
          for (let j = i + 1; j < active.length; j++) {
            const a = active[i], b = active[j]
            const sharedDays = (a.day_of_week as number[]).filter((d) => (b.day_of_week as number[]).includes(d))
            if (sharedDays.length === 0) continue
            const aStart = a.start_time, aEnd = a.end_time, bStart = b.start_time, bEnd = b.end_time
            if (aStart < bEnd && bStart < aEnd) {
              overlaps.push(`${a.name} ↔ ${b.name}`)
            }
          }
        }
        if (overlaps.length === 0) return null
        return (
          <Card className="border-orange-200 bg-orange-50">
            <CardContent className="py-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-orange-800 font-medium">Sesiones solapadas detectadas:</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {overlaps.slice(0, 3).map((o, i) => (
                      <span key={i} className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded">{o}</span>
                    ))}
                    {overlaps.length > 3 && <span className="text-xs text-orange-600">+{overlaps.length - 3} más</span>}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })()}

      {error ? (
        <Card>
          <CardContent className="py-12 text-center text-destructive">{error}</CardContent>
        </Card>
      ) : schedules.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <Clock className="w-12 h-12 mx-auto mb-2 text-muted-foreground opacity-40" />
            <h3 className="font-semibold text-lg mb-1">Sin horarios configurados</h3>
            <p className="text-muted-foreground mb-4">
              Define las sesiones recurrentes de entrenamiento
            </p>
            <Link href="/dashboard/calendar/new">
              <Button>Crear Primera Sesión</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Today's Sessions */}
          {todaySessions.length > 0 && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  Hoy — {new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {todaySessions.map((s) => {
                  const venue = s.venues as { id: string; name: string } | null
                  const durationMin = (() => {
                    const [sh, sm] = s.start_time.split(":").map(Number)
                    const [eh, em] = s.end_time.split(":").map(Number)
                    return (eh * 60 + em) - (sh * 60 + sm)
                  })()
                  const attCount = ((s.attendance as Array<{ id: string }> | null) ?? []).length
                  const occ = s.capacity && s.capacity > 0 ? Math.round((attCount / s.capacity) * 100) : null
                  return (
                    <Link key={s.id} href={`/dashboard/calendar/${s.id}`}>
                      <div className="p-3 rounded-lg border bg-background hover:border-primary transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-sm truncate">{s.name}</p>
                          {s.capacity && (
                            <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0 ${
                              occ !== null && occ >= 90 ? 'bg-red-100 text-red-700' :
                              occ !== null && occ >= 70 ? 'bg-yellow-100 text-yellow-700' :
                              'bg-green-100 text-green-700'
                            }`}>
                              {attCount}/{s.capacity}{occ !== null ? ` (${occ}%)` : ''}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
                          <span className="ml-1.5 text-muted-foreground/70">({durationMin}min)</span>
                        </p>
                        {venue && <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{venue.name}</p>}
                      </div>
                    </Link>
                  )
                })}
              </CardContent>
            </Card>
          )}

          {/* Weekly view */}
          <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <div className="grid gap-2 min-w-[560px] md:min-w-0 md:grid-cols-7">
            {[1, 2, 3, 4, 5, 6, 0].map((dow) => (
              <div key={dow} className="min-w-[72px]">
                <div className={`text-center text-xs font-bold py-1 rounded-t-md ${
                  dow === todayDow ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}>
                  {DAYS[dow]}
                  {(byDay[dow]?.length ?? 0) > 0 && (() => {
                    const totalMin = (byDay[dow] ?? []).reduce((s, sess) => {
                      const [sh, sm] = sess.start_time.split(':').map(Number)
                      const [eh, em] = sess.end_time.split(':').map(Number)
                      return s + (eh * 60 + em) - (sh * 60 + sm)
                    }, 0)
                    return (
                      <span className="ml-1 text-[11px] font-normal opacity-80">
                        ({byDay[dow].length}) {totalMin}min
                      </span>
                    )
                  })()}
                  {dow === todayDow && <span className="ml-1">•</span>}
                </div>
                <div className="space-y-1 p-1 min-h-24 bg-muted/20 rounded-b-md">
                  {(byDay[dow] ?? []).map((s) => (
                    <Link key={s.id} href={`/dashboard/calendar/${s.id}`}>
                      <div className="p-1.5 rounded bg-background border hover:border-primary transition-colors text-xs">
                        <p className="font-medium truncate">{s.name}</p>
                        <p className="text-muted-foreground">{s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</p>
                        {(s.venues as { name: string } | null)?.name && (
                          <p className="text-[11px] text-muted-foreground/70 truncate">📍 {(s.venues as { name: string }).name}</p>
                        )}
                        {s.capacity && (() => {
                          const n = ((s.attendance as Array<{ id: string }> | null) ?? []).length
                          const p = Math.round((n / s.capacity) * 100)
                          if (p >= 100) return (
                            <p className="text-[11px] font-bold text-red-600 bg-red-50 rounded px-1">🔴 LLENO {n}/{s.capacity}</p>
                          )
                          return (
                            <p className={`text-[11px] font-medium ${
                              p >= 90 ? 'text-red-600' : p >= 70 ? 'text-yellow-600' : 'text-green-600'
                            }`}>{n}/{s.capacity}</p>
                          )
                        })()}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
          </div>

          {/* Upcoming competitions & matches */}
          {upcomingEvents.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Trophy className="w-5 h-5 text-primary" />
                Próximos eventos ({upcomingEvents.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingEvents.map((ev) => {
                  const dateLabel = new Date(ev.date + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' })
                  const daysUntil = Math.ceil((new Date(ev.date + 'T12:00:00').getTime() - Date.now()) / 86400000)
                  const urgency = daysUntil === 0 ? 'text-green-600' : daysUntil <= 3 ? 'text-orange-600' : daysUntil <= 7 ? 'text-yellow-600' : 'text-muted-foreground'

                  if (ev.kind === 'competition') {
                    return (
                      <Link key={`comp-${ev.id}`} href={`/dashboard/competitions/${ev.id}`}>
                        <div className="p-3 rounded-lg border bg-card hover:border-primary transition-colors flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center shrink-0">
                            <Trophy className="w-4 h-4 text-purple-600" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-sm truncate">{ev.name}</p>
                            <p className={`text-xs mt-0.5 font-medium ${urgency}`}>
                              {daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `En ${daysUntil} días`} · {dateLabel}
                            </p>
                            {ev.endDate && (
                              <p className="text-xs text-muted-foreground">
                                Hasta {new Date(ev.endDate + 'T12:00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}
                              </p>
                            )}
                          </div>
                          <Badge variant="outline" className="text-xs shrink-0 capitalize">{ev.type === 'tournament' ? 'Torneo' : ev.type === 'league' ? 'Liga' : ev.type === 'friendly' ? 'Amistoso' : 'Campeonato'}</Badge>
                        </div>
                      </Link>
                    )
                  }

                  if (ev.kind === 'event') {
                    const EVENT_TYPE_LABELS: Record<string, string> = {
                      tournament: 'Torneo', seminar: 'Seminario', workshop: 'Taller',
                      meeting: 'Reunión', graduation: 'Graduación', open_mat: 'Open Mat',
                      friendly: 'Amistoso', exhibition: 'Exhibición', other: 'Evento',
                    }
                    return (
                      <div key={`ev-${ev.id}`} className="p-3 rounded-lg border bg-card hover:border-primary transition-colors flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
                          <CalendarPlus className="w-4 h-4 text-orange-600" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm truncate">{ev.name}</p>
                          <p className={`text-xs mt-0.5 font-medium ${urgency}`}>
                            {daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `En ${daysUntil} días`} · {dateLabel}
                          </p>
                          {ev.location && <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{ev.location}</p>}
                          {ev.start_time && <p className="text-xs text-muted-foreground">{ev.start_time.slice(0, 5)}{ev.end_time ? ` – ${ev.end_time.slice(0, 5)}` : ''}</p>}
                        </div>
                        <Badge variant="outline" className="text-xs shrink-0 border-orange-300 text-orange-700">
                          {EVENT_TYPE_LABELS[ev.event_type] ?? ev.event_type}
                        </Badge>
                      </div>
                    )
                  }

                  return (
                    <Link key={`match-${ev.id}`} href={ev.competitionId ? `/dashboard/competitions/${ev.competitionId}` : '#'}>
                      <div className="p-3 rounded-lg border bg-card hover:border-primary transition-colors flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                          <Swords className="w-4 h-4 text-blue-600" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm truncate">vs. {ev.opponent}</p>
                          <p className={`text-xs mt-0.5 font-medium ${urgency}`}>
                            {daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `En ${daysUntil} días`} · {dateLabel}{ev.time && <span> · {ev.time}</span>}
                          </p>
                          {ev.location && <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{ev.location}</p>}
                          {ev.competitionName && <p className="text-xs text-muted-foreground truncate">{ev.competitionName}</p>}
                        </div>
                        <Badge variant="outline" className={`text-xs shrink-0 ${ev.is_home ? 'border-green-300 text-green-700' : 'border-orange-300 text-orange-700'}`}>
                          {ev.is_home ? 'Local' : 'Visita'}
                        </Badge>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          )}

          {/* List view */}
          <div className="space-y-3">
            <h2 className="text-lg font-semibold">Todas las Sesiones</h2>
            {schedules.map((s) => {
              const venue = s.venues as { id: string; name: string } | null
              const days = (s.day_of_week as number[]).map((d) => DAYS[d])

              return (
                <Card key={s.id} className="hover:bg-accent/30 transition-colors">
                  <CardContent className="py-4">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold">{s.name}</span>
                          <Badge variant={s.access_rule === "open" ? "secondary" : "outline"} className="text-xs">
                            {s.access_rule === "open" ? "Abierta" : s.access_rule === "subscription" ? "Suscripción" : "Perfil"}
                          </Badge>
                          {!venue && (
                            <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">Sin sede</Badge>
                          )}
                          {s.capacity && s.capacity > 0 && (() => {
                            const attCount = ((s.attendance as Array<{ id: string }> | null) ?? []).length
                            const pct = Math.round((attCount / s.capacity) * 100)
                            if (pct < 90) return null
                            return (
                              <Badge variant="destructive" className="text-xs">
                                {pct >= 100 ? '🔴 Aforo completo' : `🟡 ${pct}% lleno`}
                              </Badge>
                            )
                          })()}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground flex-wrap">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
                          </span>
                          {venue && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              {venue.name}
                            </span>
                          )}
                          {s.capacity && (
                            <span className="flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" />
                              Máx. {s.capacity}
                            </span>
                          )}
                          {(() => {
                            const att = s.attendance as Array<{ id: string }> | null
                            const count = (att ?? []).length
                            return count > 0 ? (
                              <span className="flex items-center gap-1 text-primary font-medium">
                                📋 {count} asistencias
                              </span>
                            ) : null
                          })()}
                          {(() => {
                            const dowList = s.day_of_week as number[]
                            if (!dowList?.length) return null
                            const now = new Date()
                            const todayDow = now.getDay()
                            const diffs = dowList.map((d) => (d - todayDow + 7) % 7)
                            const minDiff = Math.min(...diffs)
                            const nextDate = new Date(now)
                            nextDate.setDate(nextDate.getDate() + minDiff)
                            const label = minDiff === 0 ? 'Hoy' : minDiff === 1 ? 'Mañana' : nextDate.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' })
                            return <span className={`text-xs font-medium ${minDiff === 0 ? 'text-green-600' : 'text-muted-foreground'}`}>📅 {label}</span>
                          })()}
                          {s.end_date && (() => {
                            const daysLeft = Math.ceil((new Date(s.end_date + 'T12:00:00').getTime() - Date.now()) / 86400000)
                            if (daysLeft < 0) return <span className="text-destructive text-xs font-medium">Finalizada</span>
                            if (daysLeft <= 30) return <span className={`text-xs font-medium ${daysLeft <= 7 ? 'text-red-600' : 'text-yellow-600'}`}>⏱ {daysLeft}d restantes</span>
                            return null
                          })()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex gap-1 flex-wrap justify-end">
                          {days.map((d) => (
                            <span key={d} className={`text-xs px-1.5 py-0.5 rounded font-medium ${DAY_COLORS[DAYS.indexOf(d)]}`}>
                              {d}
                            </span>
                          ))}
                        </div>
                        <Link href={`/dashboard/calendar/${s.id}/edit`}>
                          <button className="h-8 w-8 flex items-center justify-center rounded-md border border-input bg-background text-muted-foreground hover:text-foreground hover:bg-accent transition-colors">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </Link>
                        <DeleteScheduleButton scheduleId={s.id} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
