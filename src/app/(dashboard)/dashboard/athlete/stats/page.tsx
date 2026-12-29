export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { getMyStats } from "@/lib/actions/athlete-enrollment"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Activity, Trophy, CalendarDays, TrendingUp, BarChart3, Target } from "lucide-react"
import { AthleteSectionHeader } from "@/components/athlete/AthleteSectionHeader"

const STAT_ICONS: Record<string, string> = {
  goles: "⚽", goals: "⚽", puntos: "🏀", points: "🏀",
  asistencias: "🅰️", assists: "🅰️", rebotes: "🏀", rebounds: "🏀",
  tarjetas_amarillas: "🟡", yellow_cards: "🟡",
  tarjetas_rojas: "🔴", red_cards: "🔴",
  faltas: "⚠️", fouls: "⚠️",
  bloqueos: "🛡️", blocks: "🛡️",
  robos: "🤏", steals: "🤏",
  aces: "🎯", kills: "💥", digs: "🏐",
  saves: "🧤", atajadas: "🧤",
}

function statLabel(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

export default async function AthleteStatsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  let stats: Awaited<ReturnType<typeof getMyStats>> = { totals: {}, matchCount: 0, byMatch: [] }
  try {
    stats = await getMyStats()
  } catch { /* silent */ }

  const { totals, matchCount, byMatch } = stats
  const statKeys = Object.keys(totals).sort((a, b) => totals[b] - totals[a])
  const topStat = statKeys[0]

  return (
    <div className="space-y-8 pb-12 pt-1">
      <AthleteSectionHeader
        icon={Activity}
        title="Rendimiento"
        description="Métricas de desempeño técnico y físico asignadas por el cuerpo técnico."
      />

      {matchCount === 0 || statKeys.length === 0 ? (
        <Card className="border-dashed border-border bg-muted/50">
          <CardContent className="py-16 text-center">
            <BarChart3 className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground mb-2">Sin estadísticas registradas</h3>
            <p className="text-muted-foreground text-sm font-medium">
              Cuando el cuerpo técnico registre estadísticas en los partidos, aparecerán aquí.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <Card className="border border-border bg-card hover:border-input transition-colors">
              <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
                <div className="text-2xl font-semibold text-primary">{matchCount}</div>
                <p className="text-xs font-semibold text-muted-foreground mt-2">Partidos Computados</p>
              </CardContent>
            </Card>

            {topStat && (
              <Card className="border border-border bg-card hover:border-input transition-colors">
                <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-gradient-to-r from-primary/50 to-primary/10" />
                  <div className="text-2xl font-semibold text-foreground">{totals[topStat]}</div>
                  <p className="text-xs font-semibold text-muted-foreground mt-2 flex items-center gap-1">
                    {STAT_ICONS[topStat.toLowerCase()] ?? "🎯"} {statLabel(topStat)} Totales
                  </p>
                </CardContent>
              </Card>
            )}

            {topStat && matchCount > 0 && (
              <Card className="border border-border bg-card hover:border-input transition-colors">
                <CardContent className="py-6 flex flex-col items-center justify-center text-center h-full">
                  <div className="text-2xl font-semibold text-warning">
                    {(totals[topStat] / matchCount).toFixed(1)}
                  </div>
                  <p className="text-xs font-semibold text-muted-foreground mt-2 flex items-center gap-1">
                    {statLabel(topStat)} / Partido <TrendingUp className="w-3 h-3 text-warning" />
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          {/* All-time totals */}
          <Card className="border border-border overflow-hidden">
            <CardHeader className="pb-4 border-b border-border px-6 pt-6">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Trophy className="w-5 h-5 text-primary" /> Totales Acumulados
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {statKeys.map((key) => {
                  const icon = STAT_ICONS[key.toLowerCase()] ?? "📊"
                  const avg = matchCount > 0 ? (totals[key] / matchCount).toFixed(1) : "0"
                  const maxInMatch = Math.max(...byMatch.map((m) => m.stats[key] ?? 0))

                  return (
                    <div key={key} className="rounded-lg border border-border bg-muted/50 p-4 text-center hover:bg-accent transition-colors hover:border-input group">
                      <span className="text-2xl transition-transform inline-block">{icon}</span>
                      <p className="text-2xl font-semibold mt-2 text-foreground">{totals[key]}</p>
                      <p className="text-xs font-semibold text-muted-foreground mt-1">{statLabel(key)}</p>
                      <div className="flex items-center justify-center gap-3 mt-3 text-xs text-muted-foreground p-2 bg-background rounded flex-wrap">
                        <span className="font-medium whitespace-nowrap">Prom: <span className="text-primary font-semibold ml-1">{avg}</span></span>
                        <span className="w-1 h-1 rounded-full bg-muted"></span>
                        <span className="font-medium whitespace-nowrap">Máx: <span className="text-foreground font-semibold ml-1">{maxInMatch}</span></span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Per-match breakdown */}
          {byMatch.length > 0 && (
            <Card className="border border-border overflow-hidden">
              <CardHeader className="pb-4 border-b border-border px-6 pt-6">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-primary" /> Detalle por Partido
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm text-left whitespace-nowrap">
                  <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground border-b border-border">
                    <tr>
                      <th className="px-6 py-4">Fecha</th>
                      <th className="px-6 py-4">Rival</th>
                      <th className="px-6 py-4">Competencia</th>
                      {statKeys.map((k) => (
                        <th key={k} className="px-4 py-4 text-center">
                          {STAT_ICONS[k.toLowerCase()] ?? ""} {statLabel(k)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-row">
                    {byMatch.map((m, i) => (
                      <tr key={i} className="hover:bg-accent transition-colors">
                        <td className="px-6 py-4 font-medium text-foreground text-xs">
                          {m.match_date ? new Date(m.match_date + "T12:00:00").toLocaleDateString("es-CL", { day: "numeric", month: "short" }) : "—"}
                        </td>
                        <td className="px-6 py-4 text-sm font-semibold text-foreground">{m.opponent}</td>
                        <td className="px-6 py-4 text-xs font-semibold text-muted-foreground">{m.competition || "—"}</td>
                        {statKeys.map((k) => (
                          <td key={k} className="px-4 py-4 text-center">
                            {m.stats[k] ? (
                              <span className="font-mono font-semibold text-primary text-sm bg-primary-soft px-2 py-0.5 rounded">{m.stats[k]}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
