export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMyRosters } from "@/lib/actions/athlete-enrollment"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ClipboardList, Calendar, MapPin, Trophy, Shirt, ExternalLink } from "lucide-react"
import { AthleteSectionHeader } from "@/components/athlete/AthleteSectionHeader"
import { isRosterTitular } from "@/lib/roster-partition"

const TYPE_LABELS: Record<string, string> = {
  tournament: "Torneo", league: "Liga", friendly: "Amistoso", championship: "Campeonato",
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  confirmed: { label: "Confirmado", color: "bg-success-soft text-success border-success/30" },
  pending:   { label: "Pendiente",  color: "bg-warning-soft text-warning border-warning/30" },
  declined:  { label: "Descartado", color: "bg-danger-soft text-destructive border-danger/30" },
}

export default async function AthleteRostersPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  let rosters: Awaited<ReturnType<typeof getMyRosters>> = []
  try {
    rosters = await getMyRosters()
  } catch { /* silent */ }

  const today = new Date().toISOString().split("T")[0]
  const upcoming = rosters.filter((r) => r.rosters!.match_date >= today)
  const past = rosters.filter((r) => r.rosters!.match_date < today)

  return (
    <div className="space-y-8 pb-12 pt-1">
      <AthleteSectionHeader
        icon={ClipboardList}
        title="Mis citaciones"
        description="Convocatorias oficiales, torneos y partidos en los que el cuerpo técnico te ha incluido."
      />

      {rosters.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-border bg-card hover:border-input transition-colors">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-primary">{rosters.length}</div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">Total Citaciones</p>
            </CardContent>
          </Card>
          <Card className="border-success/30 bg-success-soft">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-success">{upcoming.length}</div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">Próximas</p>
            </CardContent>
          </Card>
          <Card className="border-warning/30 bg-warning-soft">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-warning">
                {rosters.filter((r) => r.is_captain).length > 0 ? "©" : "—"}
              </div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">
                {rosters.filter((r) => r.is_captain).length > 0 ? "Capitán" : "Jugador"}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {rosters.length === 0 ? (
        <Card className="border-dashed border-border bg-muted/50">
          <CardContent className="py-20 text-center">
            <ClipboardList className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground mb-2">Sin citaciones aún</h3>
            <p className="text-muted-foreground text-sm font-medium">Cuando el cuerpo técnico te incluya en una nómina, aparecerá aquí.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-1 gap-8">
          {/* Upcoming */}
          {upcoming.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold flex items-center gap-2 mb-2">
                <Calendar className="w-5 h-5 text-primary" /> Próximas Citaciones
              </h2>
              {upcoming.map((r) => {
                const roster = r.rosters!
                const isToday = roster.match_date === today
                const statusM = STATUS_META[r.status] ?? STATUS_META.pending
                const score = (() => { try { return JSON.parse(roster.notes ?? '') } catch { return null } })()

                return (
                  <Link key={r.id} href={`/dashboard/athlete/rosters/${roster.id}`} className="block group">
                    <Card className={`border-border bg-card overflow-hidden transition-colors group-hover:bg-accent group-hover:border-input ${isToday ? "ring-1 ring-primary/50" : ""}`}>
                      {isToday && <div className="h-1 bg-gradient-to-r from-primary/80 to-primary/20" />}
                      <CardContent className="p-5 sm:p-6">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                          <div className="flex items-start gap-4">
                            {/* Jersey number */}
                            <div className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center shrink-0 border ${isToday ? 'bg-primary-soft border-primary/30' : 'bg-muted/50 border-border'}`}>
                              {r.number ? (
                                <>
                                  <Shirt className={`w-4 h-4 mb-0.5 ${isToday ? 'text-primary' : 'text-muted-foreground'}`} />
                                  <span className={`text-2xl font-semibold leading-tight ${isToday ? 'text-primary' : 'text-foreground'}`}>{r.number}</span>
                                </>
                              ) : (
                                <Shirt className="w-6 h-6 text-muted-foreground" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-3 flex-wrap">
                                <p className="font-semibold text-2xl leading-tight text-foreground">{roster.name}</p>
                                {isToday && <Badge className="text-xs font-semibold bg-primary text-primary-foreground px-2">Hoy</Badge>}
                                {r.is_captain && <Badge className="text-xs font-semibold bg-warning text-warning px-2 pointer-events-none">© Capitán</Badge>}
                                <Badge
                                  variant={isRosterTitular(r.is_starter) ? "outline" : "secondary"}
                                  className="text-xs font-semibold px-2 pointer-events-none"
                                >
                                  {isRosterTitular(r.is_starter) ? "Titular" : "Suplente"}
                                </Badge>
                              </div>

                              <div className="flex items-center gap-4 mt-3 text-xs font-semibold text-muted-foreground flex-wrap">
                                <span className="flex items-center gap-1.5 border border-border bg-background px-2 py-1 rounded">
                                  <Calendar className="w-3.5 h-3.5 text-primary" />
                                  {new Date(roster.match_date + "T12:00:00").toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}
                                </span>
                                {roster.opponent && (
                                  <span className="flex items-center gap-1.5 text-foreground">
                                    <span className="text-muted-foreground">vs.</span> {roster.opponent}
                                  </span>
                                )}
                              </div>
                              
                              <div className="flex items-center gap-3 mt-2 flex-wrap text-muted-foreground">
                                {r.position && (
                                  <Badge variant="outline" className="text-xs font-semibold border-border bg-muted/50">
                                    {r.position}
                                  </Badge>
                                )}
                                {roster.competitions && (
                                  <span className="text-xs font-semibold flex items-center gap-1.5">
                                    <Trophy className="w-3.5 h-3.5" />
                                    {TYPE_LABELS[roster.competitions.type] ?? roster.competitions.type} <span className="text-muted-foreground">•</span> {roster.competitions.name}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex flex-col items-end gap-3 self-end sm:self-center">
                            <Badge className={`text-xs font-semibold px-3 py-1 ${statusM.color}`}>
                              {statusM.label}
                            </Badge>
                            <ExternalLink className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                          </div>
                        </div>

                        {/* Live Score */}
                        {score && score.status === "live" && (
                          <div className="mt-5 pt-5 border-t border-border flex items-center justify-between">
                            <div className="flex items-center gap-3 text-danger">
                              <span className="w-2.5 h-2.5 rounded-full bg-danger animate-pulse" />
                              <span className="text-xs font-semibold">En juego</span>
                            </div>
                            <span className="text-2xl font-semibold bg-card px-4 py-1 rounded-sm border border-danger/30 text-foreground">
                              {score.home} <span className="text-muted-foreground font-medium">–</span> {score.away}
                            </span>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </Link>
                )
              })}
            </div>
          )}

          {/* Past */}
          {past.length > 0 && (
            <div className="space-y-3 mt-6">
              <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
                <ClipboardList className="w-5 h-5 text-muted-foreground" /> Citaciones Pasadas
              </h2>
              <div className="grid md:grid-cols-2 gap-4">
                {past.slice(0, 20).map((r) => {
                  const roster = r.rosters!
                  const score = (() => { try { return JSON.parse(roster.notes ?? '') } catch { return null } })()

                  return (
                    <Link key={r.id} href={`/dashboard/athlete/rosters/${roster.id}`} className="block group">
                      <Card className="border-border bg-muted/50 hover:bg-accent transition-colors">
                        <CardContent className="py-4 px-5">
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold truncate">{roster.name}</p>
                                {r.is_captain && <span className="text-xs bg-warning text-warning px-1 py-0.5 rounded font-semibold">©</span>}
                                {!isRosterTitular(r.is_starter) && (
                                  <span className="text-xs bg-muted text-background px-1 py-0.5 rounded font-semibold">SUB</span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-muted-foreground mt-1 truncate">
                                {new Date(roster.match_date + "T12:00:00").toLocaleDateString("es-CL", { day: "numeric", month: "short" })}
                                {roster.opponent && <><span className="mx-1 text-muted-foreground">•</span> vs. {roster.opponent}</>}
                                {r.position && <><span className="mx-1 text-muted-foreground">•</span> {r.position}</>}
                              </p>
                            </div>
                            {score && score.status === "finished" && (
                              <span className="text-sm font-semibold text-foreground whitespace-nowrap bg-background border border-border px-2 py-0.5 rounded">
                                {score.home} – {score.away}
                              </span>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
