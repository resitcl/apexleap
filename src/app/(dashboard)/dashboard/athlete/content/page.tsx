export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { FileText, Image as ImageIcon, Play, type LucideIcon } from "lucide-react"
import { mediaCategories, thumbnailOf, type MediaItem } from "@/components/media/media"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { FilterField, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination } from "@/components/ui/page-kit"
import { getClubVocab } from "@/lib/actions/club-context"
import { getFeaturedMedia, getMediaByMonth, getMediaItems, getMediaWeekBuckets, getMediaYears } from "@/lib/actions/media"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, plural } from "@/lib/format"
import { effectiveMediaDay, groupMediaByWeek, monthLabelEs, weekOfMonthRange } from "@/lib/media-archive"

export const metadata = { title: "Contenido" }

const PATH = "/dashboard/athlete/content"
const PAGE_SIZE = 24
/** Un mes se muestra entero, separado por semanas. */
const MONTH_LIMIT = 500
const WEEKS = [1, 2, 3, 4, 5]
/** Lo que el club deja solo para su equipo no llega al portal. */
const VISIBLE = ["public", "members"]

const TYPES = [
  { value: "", label: "Todo" },
  { value: "video", label: "Videos" },
  { value: "photo", label: "Fotos" },
]

const TYPE_ICON: Record<string, LucideIcon> = { video: Play, photo: ImageIcon }

/** «1 al 7», los días del mes que cubre esa semana. */
function weekDays(month: string, week: number) {
  const range = weekOfMonthRange(month, week)
  if (!range) return ""
  const [from, to] = [range.start, range.end].map((ymd) => Number(ymd.slice(8)))
  return from === to ? String(from) : `${from} al ${to}`
}

interface PageProps {
  searchParams: Promise<{
    type?: string
    category?: string
    page?: string
    month?: string
    year?: string
    week?: string
    search?: string
  }>
}

export default async function AthleteContentPage({ searchParams }: PageProps) {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")

  const params = await searchParams
  const type = params.type ?? ""
  const category = params.category ?? ""
  const search = params.search ?? ""
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : ""
  const week = month && /^[1-5]$/.test(params.week ?? "") ? Number(params.week) : undefined
  const year = !month && /^\d{4}$/.test(params.year ?? "") ? Number(params.year) : undefined
  const page = Math.max(1, Number(params.page) || 1)

  const wholeMonth = !!month && !week
  const filtered = !!(type || category || search || month || year)

  const [vocab, timeZone, data] = await Promise.all([
    getClubVocab(),
    getClubTimeZone(),
    load({ type, category, search, month, week, year, page: wholeMonth ? 1 : page, limit: wholeMonth ? MONTH_LIMIT : PAGE_SIZE, featured: !filtered })
      .catch((e) => {
        console.error("[contenido] no se pudo cargar:", e)
        return null
      }),
  ])

  if (!data) {
    return (
      <Page>
        <PageHeader />
        <Callout tone="danger">No pudimos cargar el contenido. Recarga la página para intentarlo de nuevo.</Callout>
      </Page>
    )
  }

  const { items, total, months, weekCounts, featured } = data
  const today = todayYmd(timeZone)

  const categories = mediaCategories(vocab.isTeamSport)

  const href = (patch: Record<string, string | undefined>) => {
    const query = new URLSearchParams()
    const current = { search, type, category, month, week: week && String(week), year: year && String(year) }
    for (const [key, value] of Object.entries({ ...current, ...patch })) if (value) query.set(key, value)
    return `${PATH}${query.size > 0 ? `?${query}` : ""}`
  }

  const grid = (list: MediaItem[]) => (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 md:gap-x-4 xl:grid-cols-4">
      {list.map((item) => (
        <MediaTile key={item.id} item={item} today={today} category={categories.find((c) => c.value === item.category)?.label} />
      ))}
    </ul>
  )
  const block = (title: string, list: MediaItem[]) => list.length > 0 && (
    <section key={title} className="space-y-3">
      <h2 className="text-base font-semibold">{title}</h2>
      {grid(list)}
    </section>
  )

  const byWeek = groupMediaByWeek(items)
  const weeks = WEEKS.filter((w) => weekCounts[w - 1] > 0 || w === week)

  if (total === 0 && !filtered) {
    return (
      <Page>
        <PageHeader />
        <EmptyState title="Todavía no hay contenido" description="Cuando tu club publique fotos o videos, los verás aquí." />
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader />

      <ListFilters
        searchLabel="Título o descripción"
        active={[month, category, year].filter(Boolean).length}
        chips={
          <FilterRow label="Tipo de contenido">
            {TYPES.map((t) => <FilterLink key={t.value} href={href({ type: t.value })} active={type === t.value}>{t.label}</FilterLink>)}
          </FilterRow>
        }
        fields={
          <>
            <FilterField label="Mes">
              <select name="month" defaultValue={month} className="field w-full font-normal">
                <option value="">Todos</option>
                {month && !months.some(([key]) => key === month) && <option value={month}>{monthLabelEs(month)}</option>}
                {months.map(([key, count]) => <option key={key} value={key}>{monthLabelEs(key)} ({count})</option>)}
              </select>
            </FilterField>
            <FilterField label="Categoría">
              <select name="category" defaultValue={category} className="field w-full font-normal">
                <option value="">Todas</option>
                {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </FilterField>
            {/* Vacíos: con otro mes no quedan puestos la semana ni el año de antes. */}
            <input type="hidden" name="week" value="" />
            <input type="hidden" name="year" value="" />
          </>
        }
      />

      {month && weeks.length > 1 && (
        <FilterRow label="Semana">
          <FilterLink href={href({ week: "" })} active={!week}>Todo el mes</FilterLink>
          {weeks.map((w) => <FilterLink key={w} href={href({ week: String(w) })} active={week === w}>{weekDays(month, w)}</FilterLink>)}
        </FilterRow>
      )}

      {filtered && total > 0 && (
        <p className="-mb-2 text-muted-foreground">
          {plural(total, "resultado", "resultados")}{month ? ` en ${monthLabelEs(month).toLowerCase()}` : year ? ` en ${year}` : ""}
          {" · "}
          <Link href={PATH} className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
        </p>
      )}

      {total === 0 ? (
        <EmptyState
          title="Nada coincide con estos filtros"
          description="Prueba con otra palabra, otro mes u otra categoría."
          action={<Button asChild variant="outline"><Link href={PATH}>Quitar filtros</Link></Button>}
        />
      ) : wholeMonth ? (
        <>
          {total > MONTH_LIMIT && <Callout>Aquí están los primeros {MONTH_LIMIT}. Para ver el resto, elige una semana o busca por título.</Callout>}
          {WEEKS.map((w) => block(`${weekDays(month, w)} de ${formatDay(`${month}-01`, { month: "long" })}`, byWeek.get(w) ?? []))}
        </>
      ) : (
        <>
          {block("Destacados", featured)}
          {featured.length > 0 ? block("Lo último", items) : grid(items)}
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} href={(n) => href({ page: String(n) })} noun="publicaciones" />
        </>
      )}
    </Page>
  )
}

/** La página pedida de la lista y lo que necesitan los filtros. */
async function load({ type, category, search, month, week, year, page, limit, featured }: {
  type: string
  category: string
  search: string
  month: string
  week: number | undefined
  year: number | undefined
  page: number
  limit: number
  featured: boolean
}) {
  const [list, months, weekCounts, highlights] = await Promise.all([
    getMediaItems({
      type: type || undefined,
      category: category || undefined,
      search: search || undefined,
      month: month || undefined,
      weekOfMonth: week,
      year,
      visibilityIn: VISIBLE,
      page,
      limit,
    }),
    // Si fallan, se pierden esos filtros o los destacados, pero no la página.
    getMediaYears().then((years) => Promise.all(years.map((y) => getMediaByMonth(y, { visibilityIn: VISIBLE })))).catch(() => []),
    month ? getMediaWeekBuckets(month, { visibilityIn: VISIBLE }).catch(() => []) : [],
    featured && page === 1 ? getFeaturedMedia(4).catch(() => []) : [],
  ])
  return {
    items: list.items as MediaItem[],
    total: list.total,
    /** Solo los meses con algo publicado, del más nuevo al más antiguo. */
    months: months
      .flatMap((byMonth) => Object.entries(byMonth).map(([key, m]): [string, number] => [key, m.total]))
      .sort(([a], [b]) => b.localeCompare(a)),
    weekCounts,
    featured: highlights as MediaItem[],
  }
}

function MediaTile({ item, today, category }: { item: MediaItem; today: string; category?: string }) {
  const thumbnail = thumbnailOf(item)
  const Icon = TYPE_ICON[item.type] ?? FileText
  const day = effectiveMediaDay(item)
  const date = day && formatDay(day, { day: "numeric", month: "short", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) })

  return (
    <li>
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumbnail && <img src={thumbnail} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
          {(!thumbnail || item.type === "video") && (
            <span className="relative flex size-9 items-center justify-center rounded-full bg-background text-foreground md:size-11">
              <Icon aria-hidden className="size-4 md:size-5" />
            </span>
          )}
        </span>
        <span className="mt-2 line-clamp-2 font-medium break-words group-hover:underline">{item.title}</span>
        <span className="block text-muted-foreground">{[date, category].filter(Boolean).join(" · ")}</span>
        {item.description && <span className="block truncate text-muted-foreground">{item.description}</span>}
      </a>
    </li>
  )
}
