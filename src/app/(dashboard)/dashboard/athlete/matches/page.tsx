export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMyMatches } from "@/lib/actions/athlete-enrollment"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Swords, Calendar, MapPin, Trophy, TrendingUp, TrendingDown, Minus } from "lucide-react"
import { AthleteSectionHeader } from "@/components/athlete/AthleteSectionHeader"

export default async function AthleteMatchesPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  let matches: Awaited<ReturnType<typeof getMyMatches>> = []
  try {
    matches = await getMyMatches()
  } catch { /* silent */ }

  type Match = {
    id: string; opponent: string | null; match_date: string; location: string | null
    is_home: boolean; home_score: number | null; away_score: number | null
    status: string; notes: string | null
    competitions: { id: string; name: string } | null
  }
  const typedMatches = matches as unknown as Match[]

  const finished = typedMatches.filter((m) => m.status === "finished")
  const wins = finished.filter((m) => {
    const our = m.is_home ? m.home_score : m.away_score
    const their = m.is_home ? m.away_score : m.home_score
    return our !== null && their !== null && our > their
  }).length
  const draws = finished.filter((m) => m.home_score !== null && m.home_score === m.away_score).length
  const losses = finished.length - wins - draws

  const today = new Date().toISOString().split("T")[0]
  const upcomingMatches = typedMatches.filter((m) => m.match_date >= today && m.status !== "finished")
  const pastMatches = typedMatches.filter((m) => m.match_date < today || m.status === "finished")

  return (
    <div className="space-y-8 pb-12 pt-1">
      <AthleteSectionHeader
        icon={Swords}
        title="Mis partidos"
        description="Historial oficial de encuentros, torneos y resultados en los que has participado."
      />

      {/* Record summary */}
      {finished.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-border bg-card hover:border-input transition-colors">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-primary">{finished.length}</div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">Jugados</p>
            </CardContent>
          </Card>
          <Card className="border-success/30 bg-success-soft">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-success">{wins}</div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">V</p>
            </CardContent>
          </Card>
          <Card className="border-warning/30 bg-warning-soft">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-warning">{draws}</div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">E</p>
            </CardContent>
          </Card>
          <Card className="border-danger/30 bg-danger-soft">
            <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
              <div className="text-2xl font-semibold text-destructive">{losses}</div>
              <p className="text-xs font-semibold text-muted-foreground mt-2">D</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Win rate bar */}
      {finished.length > 0 && (
        <Card className="border border-border bg-card overflow-hidden p-6">
          <div className="flex items-center justify-between mb-4">
            <p className="text-base font-semibold text-foreground">Rendimiento Global</p>
            <Badge variant="secondary" className="bg-primary-soft text-primary border border-primary/30 text-xs font-semibold">
              {Math.round((wins / finished.length) * 100)}% victorias
            </Badge>
          </div>
          <div className="w-full h-2 rounded-full bg-muted overflow-hidden flex">
            {wins > 0 && <div className="bg-success h-full transition-colors" style={{ width: `${(wins / finished.length) * 100}%` }} />}
            {draws > 0 && <div className="bg-warning h-full transition-colors" style={{ width: `${(draws / finished.length) * 100}%` }} />}
            {losses > 0 && <div className="bg-destructive h-full transition-colors" style={{ width: `${(losses / finished.length) * 100}%` }} />}
          </div>
          <div className="flex items-center gap-6 mt-4 text-xs font-semibold text-muted-foreground justify-center">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-success" />{wins} Victorias</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-warning" />{draws} Empates</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-destructive" />{losses} Derrotas</span>
          </div>
        </Card>
      )}

      {typedMatches.length === 0 ? (
        <Card className="border-dashed border-border bg-muted/50">
          <CardContent className="py-20 text-center">
            <Swords className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground mb-2">Sin partidos registrados</h3>
            <p className="text-muted-foreground text-sm font-medium">
              Cuando participes en encuentros oficiales de tu club o equipo, los marcadores aparecerán aquí.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2 mb-2">
              <Calendar className="w-5 h-5 text-primary" /> Próximos Encuentros
            </h2>
            {upcomingMatches.length === 0 ? (
              <p className="text-sm font-medium text-muted-foreground py-4">No hay partidos próximos programados.</p>
            ) : (
              upcomingMatches.map((m) => (
                <Link key={m.id} href={`/dashboard/matches/${m.id}`} className="block group/card">
                <Card className="border-border bg-card hover:bg-accent transition-colors overflow-hidden group">
                  <div className="h-1 bg-gradient-to-r from-primary to-primary/30" />
                  <CardContent className="p-5 flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary-soft flex items-center justify-center shrink-0 border border-primary/30">
                      <Swords className="w-6 h-6 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-base text-foreground flex items-center gap-2">
                        vs. {m.opponent ?? "Por definir"}
                        {m.status === "in_progress" && (
                          <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-semibold text-muted-foreground">
                        <span className="flex items-center gap-1 text-primary">
                          <Calendar className="w-3 h-3" />
                          {new Date(m.match_date + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short" })}
                        </span>
                        <span className="flex items-center gap-1 border border-border bg-background px-1.5 py-0.5 rounded">
                          {m.is_home ? "Local" : "Visita"}
                        </span>
                        {m.location && (
                          <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{m.location}</span>
                        )}
                      </div>
                      {m.competitions && (
                        <Badge variant="outline" className="mt-3 text-xs font-semibold border-border bg-muted/50">
                          {m.competitions.name}
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
                </Link>
              ))
            )}
          </div>

          <div className="space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2 mb-2">
              <Trophy className="w-5 h-5 text-muted-foreground" /> Resultados Pasados
            </h2>
            {pastMatches.length === 0 ? (
               <p className="text-sm font-medium text-muted-foreground py-4">Aún no hay resultados de partidos anteriores.</p>
            ) : (
              pastMatches.map((m) => {
                const ourScore = m.is_home ? m.home_score : m.away_score
                const theirScore = m.is_home ? m.away_score : m.home_score
                const hasScore = ourScore !== null && theirScore !== null
                const won = hasScore && ourScore! > theirScore!
                const lost = hasScore && ourScore! < theirScore!
                const drew = hasScore && ourScore === theirScore

                return (
                  <Link key={m.id} href={`/dashboard/matches/${m.id}`} className="block group/card">
                  <Card className="border-border bg-card overflow-hidden hover:border-border transition-colors">
                    <CardContent className="p-4 flex items-center gap-4">
                      {/* Result indicator */}
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 border ${
                        won ? "bg-success-soft border-success/30 text-success" : 
                        lost ? "bg-danger-soft border-danger/30 text-destructive" : 
                        drew ? "bg-warning-soft border-warning/30 text-warning" : 
                        "bg-muted border-border text-muted-foreground"
                      }`}>
                        {won ? <TrendingUp className="w-5 h-5" /> :
                         lost ? <TrendingDown className="w-5 h-5" /> :
                         drew ? <Minus className="w-5 h-5" /> :
                         <Swords className="w-5 h-5" />}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">vs. {m.opponent ?? "—"}</p>
                          {hasScore && (
                            <span className={`text-base font-semibold px-2 py-0.5 rounded-sm bg-background border border-border ${
                              won ? "text-success" : lost ? "text-destructive" : "text-warning"
                            }`}>
                              {ourScore} – {theirScore}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-muted-foreground mt-1.5 flex flex-wrap gap-2 items-center">
                          {new Date(m.match_date + "T12:00:00").toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" })}
                          <span className="text-muted-foreground">•</span>
                          {m.is_home ? "Local" : "Visita"}
                          {m.competitions && <>
                            <span className="text-muted-foreground">•</span>
                            <span className="truncate max-w-[120px]">{m.competitions.name}</span>
                          </>}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                  </Link>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
