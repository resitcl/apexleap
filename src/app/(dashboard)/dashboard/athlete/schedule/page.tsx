export const dynamic = "force-dynamic"

import { redirect } from "next/navigation"
import { DateRow } from "@/components/athlete/DateRow"
import { classNoun, getUpcomingClasses, getUpcomingEvents } from "@/components/athlete/agenda"
import { capitalize, timeRange } from "@/components/calendar/format"
import { PageHeader } from "@/components/shell/PageHeader"
import { EmptyState, Page, Panel } from "@/components/ui/page-kit"
import { getClubVocab } from "@/lib/actions/club-context"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay } from "@/lib/format"

export const metadata = { title: "Horarios" }

export default async function AthleteSchedulePage() {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const today = todayYmd(await getClubTimeZone())
  const [vocab, week, events] = await Promise.all([
    getClubVocab(),
    getUpcomingClasses(today),
    getUpcomingEvents(today).catch(() => []),
  ])

  const noun = classNoun(vocab.session).many
  const venues = [...new Set(week.flatMap((day) => day.classes.map((c) => c.venues?.name)))]
  const hasClasses = week.some((day) => day.classes.length > 0)

  return (
    <Page>
      <PageHeader />

      <div className={events.length > 0 ? "grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "max-w-3xl"}>
        {hasClasses ? (
          <Panel
            flush
            title="Próximos 7 días"
            // Con una sola sede basta decirla una vez.
            aside={venues.length === 1 && venues[0] && <span className="text-muted-foreground">{venues[0]}</span>}
          >
            <ol>
              {week.map(({ date, classes }, i) => (
                <li key={date} className="border-t border-row px-4 py-3 sm:flex sm:gap-6 md:px-5">
                  <h3 className="shrink-0 font-semibold max-sm:mb-1.5 sm:w-32">
                    {i === 0 ? "Hoy" : i === 1 ? "Mañana" : capitalize(formatDay(date, { weekday: "long" }))}{" "}
                    <time dateTime={date} className="font-normal text-muted-foreground">{formatDay(date)}</time>
                  </h3>
                  {classes.length === 0 ? (
                    <p className="text-muted-foreground">Sin {noun}</p>
                  ) : (
                    <ul className="min-w-0 flex-1 space-y-2">
                      {classes.map((c) => (
                        <li key={c.id} className="flex gap-4">
                          <span className="w-24 shrink-0 tabular-nums">{timeRange(c.start_time, c.end_time)}</span>
                          <span className="min-w-0 break-words">
                            <span className="block font-medium">{c.name}</span>
                            {venues.length > 1 && c.venues && <span className="block text-muted-foreground">{c.venues.name}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </Panel>
        ) : (
          <EmptyState title="Todavía no hay horarios" description={`Cuando se publiquen ${noun}, aparecerán aquí día por día.`} />
        )}

        {events.length > 0 && (
          <Panel flush title="Próximos eventos">
            <ul>
              {events.map((e) => <DateRow key={e.id} date={e.date} title={e.name} detail={e.detail} aside={e.time} href={e.href} />)}
            </ul>
          </Panel>
        )}
      </div>
    </Page>
  )
}
