export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { dayMonth } from "@/components/matches/match-info"
import { sortStats, statName } from "@/components/matches/match-stats"
import { PageHeader } from "@/components/shell/PageHeader"
import { Callout, EmptyState, Page, Panel } from "@/components/ui/page-kit"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getMyStats } from "@/lib/actions/athlete-enrollment"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { plural } from "@/lib/format"

export const metadata = { title: "Estadísticas" }

const NUMBER = "text-right tabular-nums last:pr-4 md:last:pr-5"
const FIRST = "sticky left-0 bg-card bg-clip-padding pl-5 md:pl-6"

const number = (value: number) => value.toLocaleString("es-CL", { maximumFractionDigits: 1 })

export default async function AthleteStatsPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const stats = await getMyStats().catch(() => null)
  const { totals, matchCount, byMatch } = stats ?? { totals: {}, matchCount: 0, byMatch: [] }
  const keys = sortStats(Object.keys(totals))

  return (
    <Page>
      <PageHeader title="Partidos" />

      {!stats && <Callout tone="danger">No pudimos cargar tus estadísticas. Recarga la página para intentarlo de nuevo.</Callout>}

      {stats && keys.length === 0 && (
        <EmptyState title="Todavía no tienes estadísticas" description="Cuando el club anote las tuyas en un partido, aparecerán aquí." />
      )}

      {keys.length > 0 && (
        <>
          <Panel flush title="Totales" aside={<span className="text-muted-foreground">{plural(matchCount, "partido", "partidos")}</span>}>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6 md:pl-6"><span className="sr-only">Estadística</span></TableHead>
                  <TableHead className={NUMBER}>Total</TableHead>
                  <TableHead className={NUMBER}>Por partido</TableHead>
                  <TableHead className={NUMBER}>Máximo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keys.map((key) => (
                  <TableRow key={key} className="hover:bg-transparent">
                    <TableCell className="pl-6 font-medium whitespace-normal md:pl-6">{statName(key)}</TableCell>
                    <TableCell className={NUMBER}>{number(totals[key])}</TableCell>
                    <TableCell className={NUMBER}>{number(totals[key] / matchCount)}</TableCell>
                    <TableCell className={NUMBER}>{number(Math.max(...byMatch.map((m) => m.stats[key] ?? 0)))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>

          <Panel flush title="Partido a partido">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className={FIRST}>Partido</TableHead>
                  {keys.map((key) => <TableHead key={key} className={NUMBER}>{statName(key)}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {byMatch.map((m, i) => (
                  <TableRow key={i} className="hover:bg-transparent">
                    <TableCell className={FIRST}>
                      <span className="block max-w-44 truncate font-medium">{m.opponent}</span>
                      <span className="block max-w-44 truncate text-muted-foreground">
                        {[m.match_date && dayMonth(m.match_date), m.competition].filter(Boolean).join(", ")}
                      </span>
                    </TableCell>
                    {keys.map((key) => <TableCell key={key} className={NUMBER}>{m.stats[key] ? number(m.stats[key]) : ""}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </>
      )}
    </Page>
  )
}
