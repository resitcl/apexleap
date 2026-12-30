export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { NoProfile } from "@/components/athlete/NoProfile"
import { Belt } from "@/components/athlete/belt-visual"
import { BeltGoals } from "@/components/graduations/BeltGoals"
import { BeltPath } from "@/components/graduations/BeltPath"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { DataList, EmptyState, Page, Panel } from "@/components/ui/page-kit"
import { getClubSportType } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { beltName, isBjj, progressHeadline, rankName, timeFor, type BeltProgress } from "@/lib/belt-progression"
import { formatDay } from "@/lib/format"
import { getMyBeltStatus } from "@/lib/graduations"

export const metadata = { title: "Progreso" }

/** «A tu ritmo son unas 9 semanas: vienes 2,9 veces por semana.» */
function pace({ next, waitsForAge }: BeltProgress, perWeek: number | null): string {
  if (waitsForAge) return `Se entrega desde el año en que cumples ${waitsForAge}.`
  if (next.left === 0) return "Tu profesor decide cuándo te gradúa."
  if (perWeek === null) return "Tu avance empieza con la primera clase en que marques asistencia."
  const time = timeFor(next.left, perWeek)
  if (!time) return "Llevas ocho semanas sin venir: vuelve a entrenar y tu avance sigue donde quedó."
  const visits = perWeek.toLocaleString("es-CL", { maximumFractionDigits: 1 })
  return `A tu ritmo son ${time}: vienes ${visits} ${visits === "1" ? "vez" : "veces"} por semana.`
}

export default async function ProgressPage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")
  if (!isBjj(await getClubSportType())) redirect("/dashboard/athlete")

  const status = await getMyBeltStatus()
  if (!status) return <NoProfile />
  const { rank, isSet, progress, graduations, perWeek } = status

  if (!rank) {
    return (
      <Page>
        <PageHeader />
        <EmptyState
          title="Falta registrar tu cinturón"
          description="Con él verás cuántas clases te faltan para tu próximo grado y tu próximo cinturón."
          action={<Button asChild><Link href="/dashboard/athlete/profile#ficha-deportiva">Registrar mi cinturón</Link></Button>}
        />
      </Page>
    )
  }

  // Las del cinturón actual van en su camino; aquí, las que vinieron antes.
  const earlier = graduations.filter((g) => g.date && (!progress || g.belt !== rank.belt)).reverse()

  return (
    <Page>
      <PageHeader />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="rounded-xl border bg-card px-4 py-5 md:px-5">
          <p className="mb-2 text-muted-foreground">Cinturón {rankName(rank).toLowerCase()}</p>
          <Belt {...rank} />
          {progress ? (
            <>
              <h2 className="mt-6 text-2xl font-semibold tracking-[-0.01em] text-balance">{progressHeadline(progress)}</h2>
              <p className="mt-1 mb-6 text-muted-foreground">{pace(progress, perWeek)}</p>
              <BeltGoals progress={{ ...progress, waitsForAge: null }} isOwn />
              <p className="mt-6 border-t border-row pt-4 text-muted-foreground">
                Tener las clases te habilita. Cuándo te gradúas lo decide tu profesor.
              </p>
            </>
          ) : (
            <p className="mt-5 text-muted-foreground">
              {isSet
                ? "Los grados del cinturón negro se entregan por años, no por clases."
                : "Tu profesor todavía no define cuántas clases pide cada grado. Cuando lo haga, aquí verás cuánto te falta."}
            </p>
          )}
        </section>

        {progress && (
          <Panel flush title={`Camino al ${beltName(progress.belt.belt)}`}>
            <BeltPath rank={rank} progress={progress} graduations={graduations} />
          </Panel>
        )}

        {earlier.length > 0 && (
          <Panel title={progress ? "Graduaciones anteriores" : "Tus graduaciones"}>
            <DataList
              items={earlier.map((g) => ({
                label: rankName(g),
                value: formatDay(g.date!, { day: "numeric", month: "long", year: "numeric" }),
              }))}
            />
          </Panel>
        )}
      </div>
    </Page>
  )
}
