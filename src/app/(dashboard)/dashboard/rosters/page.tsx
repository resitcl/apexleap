export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getClubMembershipRole, isClubStaffRole } from "@/lib/actions/club-context"
import { getCompetitions } from "@/lib/actions/competitions"
import { getRostersHub } from "@/lib/actions/rosters"
import { AddAthleteToRosterButton } from "@/components/competitions/AddAthleteToRosterButton"
import { DeleteRosterButton } from "@/components/competitions/DeleteRosterButton"
import { EditRosterHubButton, NewRosterHubButton } from "@/components/rosters/RosterHubDialogs"
import { partitionRosterByStarter, isRosterTitular } from "@/lib/roster-partition"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ClipboardList, Calendar, MapPin, Users, Trophy, ChevronRight } from "lucide-react"

const TYPE_LABELS: Record<string, string> = {
  tournament: "Torneo", league: "Liga", friendly: "Amistoso", championship: "Campeonato",
}

export default async function RostersPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  let rosters: Awaited<ReturnType<typeof getRostersHub>> = []
  try {
    rosters = await getRostersHub()
  } catch { /* silent */ }

  let isStaff = false
  let competitionOptions: { id: string; name: string }[] = []
  try {
    const role = await getClubMembershipRole()
    isStaff = isClubStaffRole(role)
  } catch { /* silent */ }
  if (isStaff) {
    try {
      const { competitions } = await getCompetitions({ limit: 80 })
      competitionOptions = competitions.map((c) => ({ id: c.id, name: c.name }))
    } catch { /* silent */ }
  }

  const today = new Date().toISOString().split("T")[0]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <ClipboardList className="w-8 h-8" />
            Nóminas Matchday
          </h1>
          <p className="text-muted-foreground">Citaciones próximas con validación automática de semáforo</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isStaff && <NewRosterHubButton competitions={competitionOptions} />}
          <Link href="/dashboard/competitions">
            <Badge variant="outline" className="gap-1.5 py-1.5 px-3 cursor-pointer hover:bg-accent text-sm">
              <Trophy className="w-3.5 h-3.5" />
              Ver competencias
            </Badge>
          </Link>
        </div>
      </div>

      {/* Leyenda semáforo */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-success inline-block" />Apto</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-warning inline-block" />Observación</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-danger inline-block" />Bloqueado (lesión/deuda)</span>
      </div>

      {rosters.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <ClipboardList className="w-12 h-12 mx-auto mb-3 text-muted-foreground opacity-40" />
            <h3 className="font-semibold text-base mb-1">Sin nóminas próximas</h3>
            <p className="text-muted-foreground text-sm mb-4">
              {isStaff
                ? "Crea una nómina aquí o desde el detalle de una competencia."
                : "Cuando el club programe nóminas, aparecerán aquí. El staff puede crearlas desde competencias o desde esta vista."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {isStaff && <NewRosterHubButton competitions={competitionOptions} />}
              <Link href="/dashboard/competitions">
                <Badge variant="outline" className="cursor-pointer hover:bg-accent">Ir a competencias</Badge>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {rosters.map((roster) => {
            const greenCount  = roster.athletes.filter((a) => a.semaforo === "green").length
            const yellowCount = roster.athletes.filter((a) => a.semaforo === "yellow").length
            const redCount    = roster.athletes.filter((a) => a.semaforo === "red").length
            const isToday = roster.match_date === today

            return (
              <Card key={roster.id} className={isToday ? "border-primary/30" : ""}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-base">{roster.name}</CardTitle>
                        {isToday && <Badge className="text-xs bg-primary-soft text-primary border-primary/30">Hoy</Badge>}
                        {roster.competition && (
                          <Badge variant="outline" className="text-xs">
                            {TYPE_LABELS[roster.competition.type] ?? roster.competition.type} · {roster.competition.name}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground flex-wrap">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(roster.match_date + "T12:00:00").toLocaleDateString("es-CL", {
                            weekday: "long", day: "numeric", month: "long",
                          })}
                        </span>
                        {roster.opponent && <span>vs. <strong>{roster.opponent}</strong></span>}
                        {roster.venue && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {roster.venue}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      {isStaff && (
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          <AddAthleteToRosterButton
                            rosterId={roster.id}
                            competitionId={roster.competition_id}
                            rosterAthletes={roster.athletes.map(({ id, number, position, is_captain, is_starter, athletes }) => ({
                              id,
                              number,
                              position,
                              is_captain,
                              is_starter,
                              athletes,
                            }))}
                            rosterName={roster.name}
                          />
                          <EditRosterHubButton
                            roster={{
                              id: roster.id,
                              name: roster.name,
                              match_date: roster.match_date,
                              match_time: roster.match_time ?? null,
                              opponent: roster.opponent,
                              venue: roster.venue,
                              competition_id: roster.competition_id,
                              linked_match_id: roster.linked_match_id,
                            }}
                          />
                          <DeleteRosterButton
                            rosterId={roster.id}
                            competitionId={roster.competition_id}
                            rosterName={roster.name}
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-2 flex-wrap justify-end">
                        {roster.competition && (
                          <Link href={`/dashboard/competitions/${roster.competition.id}`}>
                            <Badge variant="ghost" className="gap-1 cursor-pointer hover:bg-accent text-xs">
                              Ver competencia <ChevronRight className="w-3 h-3" />
                            </Badge>
                          </Link>
                        )}
                        {roster.linked_match_id && (
                          <Link href={`/dashboard/matches/${roster.linked_match_id}`}>
                            <Badge variant="ghost" className="gap-1 cursor-pointer hover:bg-accent text-xs">
                              Ver partido <ChevronRight className="w-3 h-3" />
                            </Badge>
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </CardHeader>

                {roster.athletes.length > 0 ? (
                  <CardContent className="pt-0 space-y-3">
                    {/* Semáforo resumen */}
                    <div className="flex items-center gap-4">
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        <Users className="w-4 h-4 text-muted-foreground" />
                        {roster.athletes.length} citados
                      </span>
                      <div className="flex items-center gap-3 text-xs">
                        {greenCount > 0 && (
                          <span className="flex items-center gap-1 text-success">
                            <span className="w-2 h-2 rounded-full bg-success" />{greenCount} aptos
                          </span>
                        )}
                        {yellowCount > 0 && (
                          <span className="flex items-center gap-1 text-warning">
                            <span className="w-2 h-2 rounded-full bg-warning" />{yellowCount} observación
                          </span>
                        )}
                        {redCount > 0 && (
                          <span className="flex items-center gap-1 text-danger">
                            <span className="w-2 h-2 rounded-full bg-danger" />{redCount} bloqueados
                          </span>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const semOrder = { red: 0, yellow: 1, green: 2 } as const
                      const sortSem = (list: typeof roster.athletes) =>
                        [...list].sort((a, b) => semOrder[a.semaforo] - semOrder[b.semaforo])
                      const { titulares, suplentes } = partitionRosterByStarter(roster.athletes)
                      const titSorted = sortSem(titulares)
                      const supSorted = sortSem(suplentes)
                      const chip = (ra: (typeof roster.athletes)[0]) => {
                        const dot = ra.semaforo === "red" ? "bg-danger" : ra.semaforo === "yellow" ? "bg-warning" : "bg-success"
                        const textColor = ra.semaforo === "red" ? "text-danger" : ""
                        const titular = isRosterTitular(ra.is_starter)
                        return (
                          <Link key={ra.id} href={`/dashboard/athletes/${ra.athletes?.id}`}>
                            <div className={`flex items-center gap-2 px-2.5 py-2 rounded-md border text-sm hover:bg-accent transition-colors cursor-pointer ${ra.semaforo === "red" ? "border-danger/30 bg-danger" : ""}`}>
                              {ra.number && (
                                <span className="w-5 h-5 rounded bg-primary-soft text-primary text-xs font-semibold flex items-center justify-center shrink-0">
                                  {ra.number}
                                </span>
                              )}
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
                              <span className={`text-xs truncate flex-1 min-w-0 ${textColor}`}>
                                {ra.athletes?.name ?? "—"}
                                {ra.is_captain && " ©"}
                              </span>
                              <span className={`text-xs font-semibold shrink-0 px-1 rounded ${titular ? "text-success" : "text-muted-foreground"}`}>
                                {titular ? "T" : "S"}
                              </span>
                              {ra.semaforo === "red" && <span className="text-xs shrink-0">🔒</span>}
                            </div>
                          </Link>
                        )
                      }
                      return (
                        <div className="space-y-3">
                          {titSorted.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-semibold text-success">Titulares</p>
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">{titSorted.map(chip)}</div>
                            </div>
                          )}
                          {supSorted.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-semibold text-muted-foreground">Suplentes / reservas</p>
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">{supSorted.map(chip)}</div>
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </CardContent>
                ) : (
                  <CardContent className="pt-0">
                    <p className="text-sm text-muted-foreground">Sin atletas citados aún</p>
                  </CardContent>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
