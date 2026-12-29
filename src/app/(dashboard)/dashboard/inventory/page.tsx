export const dynamic = "force-dynamic"

import Link from "next/link"
import { ExportInventoryButton } from "@/components/inventory/ExportInventoryButton"
import { ItemActions } from "@/components/inventory/ItemActions"
import { NewItemForm } from "@/components/inventory/NewItemForm"
import { ITEM_CATEGORIES, ITEM_CONDITIONS, categoryLabel, conditionLabel, type InventoryItem } from "@/components/inventory/items"
import { PageHeader } from "@/components/shell/PageHeader"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FilterField, ListFilters } from "@/components/ui/list-filters"
import { Callout, EmptyState, FilterLink, FilterRow, Page, Pagination, StatStrip } from "@/components/ui/page-kit"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getAthleteNames } from "@/lib/actions/athletes"
import { getClubVocab, requireClubStaffPage } from "@/lib/actions/club-context"
import { getInventoryItems } from "@/lib/actions/inventory"
import { todayYmd } from "@/lib/billing-utils"
import { getClubTimeZone } from "@/lib/club-timezone"
import { formatMoney, plural } from "@/lib/format"
import { plain } from "@/lib/search-text"

const PAGE_SIZE = 50

const CONDITION_BADGE: Record<string, "warning" | "destructive"> = { poor: "warning", broken: "destructive" }
const PERSON_STATUS: Record<string, string> = { inactive: "Inactivo", suspended: "Suspendido" }

const isShort = (i: InventoryItem) => i.quantity === 0 || (i.quantity_min > 0 && i.quantity <= i.quantity_min)
const isDamaged = (i: InventoryItem) => i.condition === "poor" || i.condition === "broken"

interface PageProps {
  searchParams: Promise<{ category?: string; condition?: string; lowStock?: string; search?: string; athleteId?: string; page?: string }>
}

export default async function InventoryPage({ searchParams }: PageProps) {
  await requireClubStaffPage()
  const params = await searchParams
  const category  = params.category  ?? ""
  /** Además de cada estado acepta `bad`: lo malo y lo roto juntos. */
  const condition = params.condition ?? ""
  const lowStock  = params.lowStock === "1" ? "1" : ""
  const search    = params.search    ?? ""
  const athleteId = params.athleteId ?? ""
  const page      = Math.max(1, Number(params.page) || 1)

  let all: InventoryItem[] = []
  let athletes: { id: string; name: string }[] = []
  let failed = false

  try {
    const [inventory, people] = await Promise.all([
      // Completo y sin filtros: las cifras y los avisos hablan de todo el inventario.
      getInventoryItems({ limit: 10000 }),
      getAthleteNames(),
    ])
    all = inventory.items as InventoryItem[]
    athletes = people.map((a) => ({ id: a.id, name: a.name }))
  } catch {
    failed = true
  }

  const [vocab, timeZone] = await Promise.all([getClubVocab(), getClubTimeZone()])

  const filtered = !!(category || condition || lowStock || search || athleteId)
  const text = plain(search).trim()
  const items = all.filter((i) =>
    (!category || i.category === category) &&
    (!condition || (condition === "bad" ? isDamaged(i) : i.condition === condition)) &&
    (!lowStock || isShort(i)) &&
    (!athleteId || i.athletes?.id === athleteId) &&
    (!text || plain(i.name).includes(text) || plain(i.serial_number).includes(text)))

  const short = all.filter(isShort)
  const outOfStock = short.filter((i) => i.quantity === 0).length
  const damaged = all.filter(isDamaged).length
  const unpriced = all.filter((i) => !i.purchase_price).length

  const serials = new Map<string, number>()
  for (const { serial_number: serial } of all) if (serial) serials.set(serial, (serials.get(serial) ?? 0) + 1)
  const repeated = [...serials].filter(([, count]) => count > 1)

  /** Dirección de esta misma página con algún filtro cambiado. Lo vacío no se escribe. */
  const query = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ category, condition, lowStock, search, athleteId, ...patch })
    for (const [key, value] of [...q]) if (!value) q.delete(key)
    return `/dashboard/inventory?${q}`
  }

  return (
    <Page>
      <PageHeader
        more={items.length > 0 && <ExportInventoryButton items={items} filename={`inventario_${todayYmd(timeZone)}`} />}
        actions={<NewItemForm athletes={athletes} />}
      />

      {failed && <Callout tone="danger">No pudimos cargar el inventario. Recarga la página para intentarlo de nuevo.</Callout>}

      {all.length > 0 && (
        <>
          <StatStrip
            stats={[
              { label: "Artículos", value: all.length },
              {
                label: "Valor de compra",
                value: formatMoney(all.reduce((sum, i) => sum + (i.purchase_price ?? 0) * i.quantity, 0)),
                hint: unpriced > 0 && `Sin contar ${unpriced} sin precio`,
              },
              {
                label: "Poco stock",
                value: short.length,
                hint: outOfStock > 0 && `${outOfStock} sin unidades`,
                tone: short.length > 0 ? "warning" : undefined,
                href: short.length > 0 ? "/dashboard/inventory?lowStock=1" : undefined,
              },
              {
                label: "En mal estado",
                value: damaged,
                tone: damaged > 0 ? "danger" : undefined,
                href: damaged > 0 ? "/dashboard/inventory?condition=bad" : undefined,
              },
            ]}
          />

          {repeated.length > 0 && (
            <Callout
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href={`/dashboard/inventory?${new URLSearchParams({ search: repeated[0][0] })}`}>Revisar</Link>
                </Button>
              }
            >
              {repeated.length > 1 && `Hay ${repeated.length} números de serie repetidos. `}
              El número de serie {repeated[0][0]} está en {repeated[0][1]} artículos.
            </Callout>
          )}

          <ListFilters
            searchLabel="Nombre o número de serie"
            active={[condition, athleteId].filter(Boolean).length}
            chips={
              <FilterRow label="Categoría y stock">
                <FilterLink href={query({ category: "" })} active={!category}>Todo</FilterLink>
                {ITEM_CATEGORIES.map((c) => (
                  <FilterLink key={c.value} href={query({ category: c.value })} active={category === c.value}>{c.label}</FilterLink>
                ))}
                <span aria-hidden className="h-5 w-px shrink-0 bg-border" />
                <FilterLink href={query({ lowStock: lowStock ? "" : "1" })} active={!!lowStock}>Poco stock</FilterLink>
              </FilterRow>
            }
            fields={
              <>
                <FilterField label="Estado">
                  <select name="condition" defaultValue={condition} className="field w-full font-normal">
                    <option value="">Cualquiera</option>
                    {ITEM_CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    <option value="bad">Malo o roto</option>
                  </select>
                </FilterField>
                {athletes.length > 0 && (
                  <FilterField label="Asignado a">
                    <select name="athleteId" defaultValue={athleteId} className="field w-full font-normal">
                      <option value="">Todos los {vocab.athletes.toLowerCase()}</option>
                      {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </FilterField>
                )}
              </>
            }
          />

          {filtered && items.length > 0 && (
            <p className="-mb-2 text-muted-foreground">
              {plural(items.length, "artículo", "artículos")}
              {" · "}
              <Link href="/dashboard/inventory" className="font-medium text-foreground underline-offset-4 hover:underline">Quitar filtros</Link>
            </p>
          )}
        </>
      )}

      {!failed && all.length === 0 && (
        <EmptyState
          title="Todavía no hay artículos"
          description="Anota el equipamiento, los uniformes y lo demás que tenga el club, para saber cuánto queda y quién lo tiene."
          action={<NewItemForm athletes={athletes} />}
        />
      )}

      {all.length > 0 && items.length === 0 && (
        <EmptyState
          title="Ningún artículo coincide"
          description="Prueba con otra búsqueda o quita los filtros."
          action={<Button asChild variant="outline"><Link href="/dashboard/inventory">Quitar filtros</Link></Button>}
        />
      )}

      {items.length > 0 && (
        <>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 md:pl-5">Artículo</TableHead>
                  <TableHead className="max-md:hidden">Estado</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead className="max-md:hidden">Asignado a</TableHead>
                  <TableHead className="text-right max-md:hidden">Valor de compra</TableHead>
                  <TableHead className="pr-4 md:pr-5"><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => {
                  const person = item.athletes
                  const details = [item.description, item.notes].filter(Boolean).join(" · ")
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="min-w-40 whitespace-normal pl-4 md:pl-5">
                        <span className="block font-medium">{item.name}</span>
                        <span className="block text-muted-foreground">
                          {categoryLabel(item.category)}
                          {item.serial_number && ` · Serie ${item.serial_number}`}
                        </span>
                        {details && <span className="line-clamp-2 text-muted-foreground">{details}</span>}
                        <span className="block text-muted-foreground md:hidden">
                          {conditionLabel(item.condition)}
                          {person && ` · Lo tiene ${person.name}`}
                        </span>
                      </TableCell>
                      <TableCell className="max-md:hidden">
                        {CONDITION_BADGE[item.condition]
                          ? <Badge variant={CONDITION_BADGE[item.condition]}>{conditionLabel(item.condition)}</Badge>
                          : conditionLabel(item.condition)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-x-2 gap-y-1 max-md:flex-col max-md:items-start">
                          <span>
                            <span className="font-medium tabular-nums">{item.quantity}</span>
                            {item.quantity_min > 0 && <span className="text-subtle-foreground tabular-nums"> · mín. {item.quantity_min}</span>}
                          </span>
                          {isShort(item) && (
                            <Badge variant={item.quantity === 0 ? "destructive" : "warning"}>
                              {item.quantity === 0 ? "Sin stock" : "Poco stock"}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="max-md:hidden">
                        {person ? (
                          <span className="flex items-center gap-2">
                            <Link href={`/dashboard/athletes/${person.id}`} className="hover:underline">{person.name}</Link>
                            {PERSON_STATUS[person.status ?? ""] && <Badge variant="warning">{PERSON_STATUS[person.status ?? ""]}</Badge>}
                          </span>
                        ) : (
                          <span className="text-subtle-foreground">Sin asignar</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums max-md:hidden">
                        {item.purchase_price ? (
                          <>
                            <span className="block font-medium">{formatMoney(item.purchase_price * item.quantity)}</span>
                            {item.quantity !== 1 && <span className="block text-xs text-subtle-foreground">{formatMoney(item.purchase_price)} cada uno</span>}
                          </>
                        ) : (
                          <span className="text-subtle-foreground">Sin precio</span>
                        )}
                      </TableCell>
                      <TableCell className="w-0 pr-3 text-right md:pr-4">
                        <ItemActions item={item} athletes={athletes} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={items.length} href={(n) => query({ page: String(n) })} noun="artículos" />
        </>
      )}
    </Page>
  )
}
