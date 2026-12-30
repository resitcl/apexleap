export const dynamic = "force-dynamic"

import Link from "next/link"
import { DocumentActions } from "@/components/documents/DocumentActions"
import { ExportDocumentsButton } from "@/components/documents/ExportDocumentsButton"
import { NewDocumentForm } from "@/components/documents/NewDocumentForm"
import { DOCUMENT_CATEGORIES, categoryLabel, isExpired, isExpiring, statusLabel, type ClubDocument } from "@/components/documents/documents"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FilterField, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination, RowList, StatStrip, pageWithin, rowClass } from "@/components/ui/page-kit"
import { PersonAvatar } from "@/components/ui/person-avatar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getAthleteNames } from "@/lib/actions/athletes"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getDocuments } from "@/lib/actions/documents"
import { daysBetweenYmd, todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatDay, plural } from "@/lib/format"
import { plain } from "@/lib/search-text"

export const metadata = { title: "Documentos" }

const PAGE_SIZE = 50
/** Con cuánta anticipación se avisa que un documento va a vencer. */
const SOON_DAYS = 30

const STATUS_BADGE: Record<string, "success" | "secondary" | "destructive"> = {
  approved: "success", expired: "destructive", rejected: "destructive",
}

interface PageProps {
  searchParams: Promise<{ category?: string; status?: string; search?: string; expiring?: string; page?: string }>
}

export default async function DocumentsPage({ searchParams }: PageProps) {
  await requireClubStaffPage()
  const params = await searchParams
  const category = params.category ?? ""
  /** Además de cada estado acepta `missing`: quiénes no tienen ningún documento. */
  const status   = params.status   ?? ""
  const search   = params.search   ?? ""
  const expiring = params.expiring ?? ""

  let all: ClubDocument[] = []
  let people: Awaited<ReturnType<typeof getAthleteNames>> = []
  let failed = false

  try {
    const [docs, athletes] = await Promise.all([
      // Sin filtros: las cifras hablan de todos los documentos, no de los que se están viendo.
      getDocuments(),
      getAthleteNames(),
    ])
    all = docs as ClubDocument[]
    people = athletes
  } catch {
    failed = true
  }

  const [vocab, timeZone] = await Promise.all([getClubVocab(), getClubTimeZone()])
  const today = todayYmd(timeZone)
  const peopleLabel = vocab.athletes.toLowerCase()

  const options = people.map((a) => ({ id: a.id, name: a.name }))
  const active = people.filter((a) => a.status === "active")
  const covered = new Set(all.map((d) => d.athletes?.id))
  const missing = active.filter((a) => !covered.has(a.id))

  /** Primero lo vencido y luego lo que está por vencer, por fecha. El resto queda como viene: lo último arriba. */
  const urgency = (d: ClubDocument) => (isExpired(d, today) ? 0 : isExpiring(d, today, SOON_DAYS) ? 1 : 2)
  const text = plain(search).trim()
  const matches = (name: string | null | undefined) => plain(name).includes(text)
  const docs = all
    .filter((d) =>
      (!category || d.category === category) &&
      (!status || (isExpired(d, today) ? "expired" : d.status) === status) &&
      (!expiring || isExpiring(d, today, Number(expiring))) &&
      (!text || matches(d.name) || matches(d.athletes?.name)))
    .sort((a, b) =>
      urgency(a) - urgency(b) ||
      (urgency(a) < 2 ? (a.expiry_date ?? "").localeCompare(b.expiry_date ?? "") : 0))
  const page = pageWithin(params.page, docs.length, PAGE_SIZE)

  const showMissing = status === "missing"
  const missingShown = missing.filter((a) => !text || matches(a.name))
  const expired = all.filter((d) => isExpired(d, today)).length
  const soon = all.filter((d) => isExpiring(d, today, SOON_DAYS)).length

  /** Dirección de esta misma página con algún filtro cambiado. Lo vacío no se escribe. */
  const query = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ category, status, search, expiring, ...patch })
    for (const [key, value] of [...q]) if (!value) q.delete(key)
    return `/dashboard/documents?${q}`
  }
  const views = [
    { label: "Todos", status: "", expiring: "" },
    { label: "Vencidos", status: "expired", expiring: "" },
    { label: "Por vencer", status: "", expiring: String(SOON_DAYS) },
    { label: "Por revisar", status: "pending", expiring: "" },
    { label: "Aprobados", status: "approved", expiring: "" },
    { label: "Rechazados", status: "rejected", expiring: "" },
  ]

  const expiry = (d: ClubDocument) => {
    if (!d.expiry_date) return null
    const days = daysBetweenYmd(today, d.expiry_date)
    return {
      date: formatDay(d.expiry_date, { day: "numeric", month: "short", year: "numeric" }),
      note: days < 0 ? `Venció hace ${plural(-days, "día", "días")}`
        : !isExpiring(d, today, SOON_DAYS) ? null
        : days === 0 ? "Vence hoy" : `Vence en ${plural(days, "día", "días")}`,
      tone: days < 0 ? "text-danger" : "text-warning",
    }
  }

  const newDocument = <NewDocumentForm athletes={options} athleteLabel={vocab.athlete} />

  return (
    <Page>
      <PageHeader
        more={!showMissing && docs.length > 0 && (
          <ExportDocumentsButton docs={docs} today={today} athleteLabel={vocab.athlete} filename={`documentos_${today}`} />
        )}
        actions={newDocument}
      />

      {failed && <Callout tone="danger">No pudimos cargar los documentos. Recarga la página para intentarlo de nuevo.</Callout>}

      {!failed && (all.length > 0 || showMissing) && (
        <>
          <StatStrip
            stats={[
              {
                label: "Vencidos",
                value: expired,
                tone: expired > 0 ? "danger" : undefined,
                href: expired > 0 ? "/dashboard/documents?status=expired" : undefined,
              },
              {
                label: "Por vencer",
                value: soon,
                hint: `En los próximos ${SOON_DAYS} días`,
                tone: soon > 0 ? "warning" : undefined,
                href: soon > 0 ? `/dashboard/documents?expiring=${SOON_DAYS}` : undefined,
              },
              people.length > 0 && {
                label: `${vocab.athletes} sin documentos`,
                value: missing.length,
                hint: `De ${plural(active.length, "activo", "activos")}`,
                href: missing.length > 0 ? "/dashboard/documents?status=missing" : undefined,
              },
            ]}
          />

          <ListFilters
            searchLabel={showMissing ? "Nombre" : `Documento o ${vocab.athlete.toLowerCase()}`}
            active={category ? 1 : 0}
            chips={
              <FilterRow label="Estado">
                {views.map((v) => (
                  <FilterLink
                    key={v.label}
                    href={query({ status: v.status, expiring: v.expiring })}
                    active={status === v.status && (v.expiring ? !!expiring : !expiring)}
                  >
                    {v.label}
                  </FilterLink>
                ))}
                {showMissing && <FilterLink href={query({ status: "" })} active>Sin documentos</FilterLink>}
              </FilterRow>
            }
            fields={!showMissing && (
              <FilterField label="Categoría">
                <select name="category" defaultValue={category} className="field w-full font-normal">
                  <option value="">Todas</option>
                  {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </FilterField>
            )}
          />

          {!showMissing && docs.length > 0 && (category || status || search || expiring) && (
            <p className="-mb-2 text-muted-foreground">
              {plural(docs.length, "documento", "documentos")}
              {" · "}
              <Link href="/dashboard/documents" className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
            </p>
          )}
        </>
      )}

      {!failed && all.length === 0 && !showMissing && (
        <EmptyState
          title="Todavía no hay documentos"
          description="Guarda aquí las fichas médicas, las autorizaciones y los demás papeles. Te avisamos cuando estén por vencer."
          action={newDocument}
        />
      )}

      {((all.length > 0 && !showMissing && docs.length === 0) || (showMissing && missingShown.length === 0)) && (
        <EmptyState
          title={showMissing ? "No falta nadie" : "Ningún documento coincide"}
          description={showMissing && !text ? `Todos los ${peopleLabel} activos tienen algún documento.` : "Prueba con otra búsqueda o quita los filtros."}
          action={<Button asChild variant="outline"><Link href="/dashboard/documents">Ver todos los documentos</Link></Button>}
        />
      )}

      {showMissing && missingShown.length > 0 && (
        <RowList>
          {missingShown.map((a) => (
            <li key={a.id} className={rowClass}>
              <PersonAvatar name={a.name} photoUrl={a.photo_url} />
              <Link href={`/dashboard/athletes/${a.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{a.name}</Link>
            </li>
          ))}
        </RowList>
      )}

      {!showMissing && docs.length > 0 && (
        <>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 md:pl-5">Documento</TableHead>
                  <TableHead className="max-md:hidden">{vocab.athlete}</TableHead>
                  <TableHead className="max-md:hidden">Vencimiento</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="pr-4 md:pr-5"><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {docs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((doc) => {
                  const state = isExpired(doc, today) ? "expired" : doc.status
                  const due = expiry(doc)
                  return (
                    <TableRow key={doc.id}>
                      <TableCell className="min-w-40 whitespace-normal pl-4 md:pl-5">
                        {doc.file_url
                          ? <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="block font-medium hover:underline">{doc.name}</a>
                          : <span className="block font-medium">{doc.name}</span>}
                        <span className="block text-muted-foreground">{categoryLabel(doc.category)}</span>
                        <span className="block text-muted-foreground md:hidden">
                          {doc.athletes?.name ?? "General"}
                          {due && <> · <span className={due.note ? due.tone : undefined}>{due.note ?? `Vence el ${due.date}`}</span></>}
                        </span>
                        {doc.notes && <span className="line-clamp-2 text-muted-foreground">{doc.notes}</span>}
                      </TableCell>
                      <TableCell className="max-md:hidden">
                        {doc.athletes
                          ? <Link href={`/dashboard/athletes/${doc.athletes.id}`} className="hover:underline">{doc.athletes.name}</Link>
                          : <span className="text-subtle-foreground">General</span>}
                      </TableCell>
                      <TableCell className="max-md:hidden">
                        {due ? (
                          <>
                            <span className="block">{due.date}</span>
                            {due.note && <span className={`block text-xs ${due.tone}`}>{due.note}</span>}
                          </>
                        ) : (
                          <span className="text-subtle-foreground">Sin fecha</span>
                        )}
                      </TableCell>
                      <TableCell><Badge variant={STATUS_BADGE[state] ?? "secondary"}>{statusLabel(state)}</Badge></TableCell>
                      <TableCell className="w-0 pr-3 text-right md:pr-4">
                        <DocumentActions doc={doc} athletes={options} athleteLabel={vocab.athlete} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={docs.length} href={(n) => query({ page: String(n) })} noun="documentos" />
        </>
      )}
    </Page>
  )
}
