export const dynamic = "force-dynamic"

import Link from "next/link"
import { redirect } from "next/navigation"
import { MediaCard } from "@/components/media/MediaCard"
import { NewMediaForm } from "@/components/media/NewMediaForm"
import { mediaCategories, type MediaCategory, type MediaItem, type MediaType } from "@/components/media/media"
import { PageHeader } from "@/components/shell/PageHeader"
import { Button } from "@/components/ui/button"
import { FilterField, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination } from "@/components/ui/page-kit"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getMediaByMonth, getMediaItems, getMediaWeekBuckets, getMediaYears } from "@/lib/actions/media"
import { checkUserHasClub } from "@/lib/actions/onboarding"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, plural } from "@/lib/format"
import { groupMediaByWeek, monthLabelEs, weekOfMonthRange } from "@/lib/media-archive"

export const metadata = { title: "Contenido" }

const PAGE_SIZE = 24
/** Un mes se muestra entero, separado por semanas. */
const MONTH_LIMIT = 500
const WEEKS = [1, 2, 3, 4, 5]

const TYPES = [
  { value: "", label: "Todo" },
  { value: "video", label: "Videos" },
  { value: "photo", label: "Fotos" },
]

interface PageProps {
  searchParams: Promise<{ type?: string; category?: string; search?: string; page?: string; month?: string; year?: string; week?: string }>
}

export default async function MediaPage({ searchParams }: PageProps) {
  const hasClub = await checkUserHasClub().catch(() => false)
  if (!hasClub) redirect("/onboarding")
  await requireClubStaffPage()

  const params   = await searchParams
  const type     = params.type     ?? ""
  const category = params.category ?? ""
  const search   = params.search   ?? ""
  const month    = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : ""
  const week     = month && /^[1-5]$/.test(params.week ?? "") ? Number(params.week) : undefined
  const year     = !month && /^\d{4}$/.test(params.year ?? "") ? Number(params.year) : undefined
  const page     = Math.max(1, Number(params.page) || 1)
  const wholeMonth = !!month && !week
  const filtered = !!(type || category || search || month || year)

  const [vocab, timeZone, data] = await Promise.all([
    getClubVocab(),
    getClubTimeZone(),
    load({ type, category, search, month, week, year, page: wholeMonth ? 1 : page, limit: wholeMonth ? MONTH_LIMIT : PAGE_SIZE })
      .catch((e) => {
        console.error("[contenido] no se pudo cargar:", e)
        return null
      }),
  ])

  if (!data?.available) {
    return (
      <Page>
        <PageHeader />
        <Callout tone="danger">
          {data
            ? "El contenido todavía no está disponible aquí."
            : "No pudimos cargar el contenido. Recarga la página para intentarlo de nuevo."}
        </Callout>
      </Page>
    )
  }

  const { items, total, months, weekCounts } = data
  const today = todayYmd(timeZone)
  const categories = mediaCategories(vocab.isTeamSport)
  const weeks = WEEKS.filter((w) => weekCounts[w - 1] > 0 || w === week)
  const byWeek = groupMediaByWeek(items)

  /** Dirección de esta misma página con algún filtro cambiado. Lo vacío no se escribe. */
  const query = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ search, type, category, month, week: week ? String(week) : "", year: year ? String(year) : "", ...patch })
    for (const [key, value] of [...q]) if (!value) q.delete(key)
    return `/dashboard/media?${q}`
  }

  // Lo que se agrega mirando un mes o una semana es, casi siempre, de esos días.
  const days = month ? (week && weekOfMonthRange(month, week)) || { start: `${month}-01`, end: `${month}-31` } : null
  const newMedia = (
    <NewMediaForm
      date={days && (today < days.start || today > days.end) ? days.start : today}
      type={(type || undefined) as MediaType | undefined}
      category={(category || undefined) as MediaCategory | undefined}
      categories={categories}
      peopleLabel={vocab.athletes.toLowerCase()}
    />
  )

  const grid = (list: MediaItem[]) => (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {list.map((item) => (
        <MediaCard key={item.id} item={item} today={today} category={categories.find((c) => c.value === item.category)?.label} />
      ))}
    </ul>
  )

  if (total === 0 && !filtered) {
    return (
      <Page>
        <PageHeader actions={newMedia} />
        <EmptyState
          title="Todavía no hay contenido"
          description={`Reúne aquí los videos y las fotos de las clases, para que tus ${vocab.athletes.toLowerCase()} puedan repasarlos.`}
          action={newMedia}
        />
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader actions={newMedia} />

      <ListFilters
        searchLabel="Título o descripción"
        active={[month, category, year].filter(Boolean).length}
        chips={
          <FilterRow label="Tipo de contenido">
            {TYPES.map((t) => <FilterLink key={t.value} href={query({ type: t.value })} active={type === t.value}>{t.label}</FilterLink>)}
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
          <FilterLink href={query({ week: "" })} active={!week}>Todo el mes</FilterLink>
          {weeks.map((w) => <FilterLink key={w} href={query({ week: String(w) })} active={w === week}>{weekDays(month, w)}</FilterLink>)}
        </FilterRow>
      )}

      {filtered && total > 0 && (
        <p className="-mb-2 text-muted-foreground">
          {plural(total, "resultado", "resultados")}{month ? ` en ${formatDay(`${month}-01`, { month: "long", year: "numeric" })}` : year ? ` en ${year}` : ""}
          {" · "}
          <Link href="/dashboard/media" className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
        </p>
      )}

      {total === 0 ? (
        <EmptyState
          title="Nada coincide"
          description="Prueba con otra palabra, otro mes u otra categoría."
          action={<Button asChild variant="outline"><Link href="/dashboard/media">Quitar filtros</Link></Button>}
        />
      ) : wholeMonth ? (
        <>
          {total > MONTH_LIMIT && <Callout>Aquí están los primeros {MONTH_LIMIT}. Para ver el resto, elige una semana o busca por título.</Callout>}
          {WEEKS.map((w) => byWeek.has(w) && (
            <section key={w} className="flex flex-col gap-3">
              <h2 className="text-base font-semibold">{weekDays(month, w)} de {formatDay(`${month}-01`, { month: "long" })}</h2>
              {grid(byWeek.get(w)!)}
            </section>
          ))}
        </>
      ) : (
        <>
          {grid(items)}
          <Pagination page={data.page} pageSize={PAGE_SIZE} total={total} href={(n) => query({ page: String(n) })} noun="publicaciones" />
        </>
      )}
    </Page>
  )
}

/** «8 al 14», los días del mes que cubre esa semana. */
function weekDays(month: string, week: number) {
  const range = weekOfMonthRange(month, week)
  if (!range) return ""
  const [from, to] = [range.start, range.end].map((ymd) => Number(ymd.slice(8)))
  return from === to ? String(from) : `${from} al ${to}`
}

/** La página pedida de la lista y lo que necesitan los filtros. */
async function load({ type, category, search, month, week, year, page, limit }: {
  type: string
  category: string
  search: string
  month: string
  week: number | undefined
  year: number | undefined
  page: number
  limit: number
}) {
  const [list, months, weekCounts] = await Promise.all([
    getMediaItems({
      type: type || undefined,
      category: category || undefined,
      search: search || undefined,
      month: month || undefined,
      weekOfMonth: week,
      year,
      page,
      limit,
    }),
    // Si fallan, se pierden esos filtros pero no la página.
    getMediaYears().then((years) => Promise.all(years.map((y) => getMediaByMonth(y)))).catch(() => []),
    month ? getMediaWeekBuckets(month).catch(() => []) : [],
  ])
  return {
    available: list.tableExists,
    items: list.items,
    total: list.total,
    page: list.page,
    /** Solo los meses con algo publicado, del más nuevo al más antiguo. */
    months: months
      .flatMap((byMonth) => Object.entries(byMonth).map(([key, m]): [string, number] => [key, m.total]))
      .sort(([a], [b]) => b.localeCompare(a)),
    weekCounts,
  }
}
