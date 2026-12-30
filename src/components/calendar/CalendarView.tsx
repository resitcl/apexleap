'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Panel } from '@/components/ui/page-kit'
import { deleteEvent } from '@/lib/actions/events'
import { formatDay, plural } from '@/lib/format'
import { tournamentIdIn } from '@/lib/smoothcomp'
import { cn } from '@/lib/utils'
import { WEEK, WEEKDAYS, capitalize, listOf, longDay, shortWeekday, weekdayOf } from './format'

type Kind = 'class' | 'event' | 'competition' | 'match'

interface Item {
  kind: Kind
  id: string
  title: string
  /** HH:MM, o vacío si no tiene hora. */
  start: string
  end: string
  /** Lo que se lee bajo el nombre: el tipo, el lugar, la competencia. */
  details: string[]
  description?: string | null
  /** Su página, si tiene. Los eventos del club no tienen: se ven y se eliminan aquí mismo. */
  href?: string
}

export type CalendarClass = Item & { kind: 'class'; days: number[]; from: string; until: string | null }
export type CalendarEvent = Item & {
  kind: Exclude<Kind, 'class'>
  date: string
  /** Último día, si se marca en todos los que dura. */
  until?: string
}

const KINDS: Record<Kind, { dot: string; one: string; many: string }> = {
  class: { dot: 'bg-subtle-foreground', one: 'clase', many: 'clases' },
  event: { dot: 'bg-warning', one: 'evento', many: 'eventos' },
  competition: { dot: 'bg-info', one: 'competencia', many: 'competencias' },
  match: { dot: 'bg-success', one: 'partido', many: 'partidos' },
}
const KIND_ORDER = Object.keys(KINDS) as Kind[]

const UPCOMING_SHOWN = 5

const lastDay = (event: CalendarEvent) => event.until ?? event.date
const byTime = (a: Item, b: Item) => a.start.localeCompare(b.start)
const ymd = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)

/** Los días que se ven en un mes: semanas completas, de lunes a domingo. */
function monthDays(year: number, month: number): string[] {
  const before = WEEK.indexOf(weekdayOf(ymd(year, month, 1)))
  const length = Number(ymd(year, month + 1, 0).slice(8))
  return Array.from({ length: Math.ceil((before + length) / 7) * 7 }, (_, i) => ymd(year, month, i - before + 1))
}

/** El mes, lo que hay en el día elegido y lo que viene. */
export function CalendarView({ today, competition, classes, events }: {
  /** AAAA-MM-DD en la hora del club: la del servidor o la del celular pueden ir un día corridas. */
  today: string
  /** Cómo se llama una competencia en el deporte del club. */
  competition: { one: string; many: string }
  classes: CalendarClass[]
  events: CalendarEvent[]
}) {
  const names = { ...KINDS, competition }
  const [selected, setSelected] = useState(today)
  const [shownMonth, setShownMonth] = useState(today.slice(0, 7))
  const [year, month] = shownMonth.split('-').map(Number)
  const showMonth = (offset: number) => setShownMonth(ymd(year, month + offset, 1).slice(0, 7))

  const itemsOn = (date: string): Item[] => {
    const weekday = weekdayOf(date)
    return [
      ...events.filter((e) => e.date <= date && date <= lastDay(e)).sort(byTime),
      // Fuera de su período una clase no se hace, y tampoco deja marcar asistencia.
      ...classes.filter((c) => c.days.includes(weekday) && c.from <= date && (!c.until || date <= c.until)).sort(byTime),
    ]
  }

  const dayItems = itemsOn(selected).sort(byTime)
  const upcoming = events.filter((e) => lastDay(e) >= today).sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b))
  const kinds = KIND_ORDER.filter((kind) => [...classes, ...events].some((item) => item.kind === kind))

  function select(date: string) {
    setSelected(date)
    setShownMonth(date.slice(0, 7))
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label="Mes" className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 aria-live="polite" className="min-w-0 flex-1 text-base font-semibold">
            {capitalize(formatDay(`${shownMonth}-01`, { month: 'long', year: 'numeric' }))}
          </h2>
          <Button type="button" variant="outline" onClick={() => select(today)}>Hoy</Button>
          <Button type="button" variant="outline" size="icon" aria-label="Mes anterior" onClick={() => showMonth(-1)}><ChevronLeft /></Button>
          <Button type="button" variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => showMonth(1)}><ChevronRight /></Button>
        </div>

        <div className="overflow-hidden rounded-xl border">
          <div aria-hidden className="grid grid-cols-7 border-b bg-card py-2 text-center text-xs text-subtle-foreground md:text-left">
            {WEEK.map((day) => (
              <span key={day} className="md:px-2">
                <span className="md:hidden">{WEEKDAYS[day][0].toUpperCase()}</span>
                <span className="max-md:hidden">{shortWeekday(day)}</span>
              </span>
            ))}
          </div>
          {/* Las líneas entre días son el fondo que asoma por la separación. */}
          <div className="grid grid-cols-7 gap-px bg-border">
            {monthDays(year, month).map((date) => (
              <DayCell
                key={date}
                date={date}
                isToday={date === today}
                inMonth={date.startsWith(shownMonth)}
                selected={date === selected}
                items={itemsOn(date)}
                names={names}
                onSelect={() => select(date)}
              />
            ))}
          </div>
        </div>

        {kinds.length > 1 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {kinds.map((kind) => (
              <li key={kind} className="flex items-center gap-1.5"><Dot kind={kind} />{capitalize(names[kind].one)}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid min-w-0 items-start gap-6 md:grid-cols-2 xl:grid-cols-1">
        <Panel
          flush
          title={capitalize(longDay(selected))}
          aside={selected === today && <span className="text-muted-foreground">Hoy</span>}
        >
          {dayItems.length > 0 ? (
            <ul>
              {dayItems.map((item) => (
                <ItemRow
                  key={`${item.kind}-${item.id}`}
                  item={item}
                  lead={item.start || 'Todo el día'}
                  sub={item.end && `a ${item.end}`}
                  detail={item.details.join(', ')}
                  description={item.description}
                  action={!item.href && <DeleteEventButton id={item.id} name={item.title} />}
                />
              ))}
            </ul>
          ) : (
            <p className="border-t border-row px-4 py-4 text-muted-foreground md:px-5">No hay nada programado.</p>
          )}
        </Panel>

        {upcoming.length > 0 && (
          <Panel flush title="Próximos eventos">
            <UpcomingList events={upcoming.slice(0, UPCOMING_SHOWN)} />
            {upcoming.length > UPCOMING_SHOWN && (
              <details className="group border-t border-row">
                <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 font-medium text-primary outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5 [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Ver {upcoming.length - UPCOMING_SHOWN} más</span>
                  <span className="hidden group-open:inline">Ver menos</span>
                </summary>
                <UpcomingList events={upcoming.slice(UPCOMING_SHOWN)} />
              </details>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}

function Dot({ kind, className }: { kind: Kind; className?: string }) {
  return <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', KINDS[kind].dot, className)} />
}

/** En celular, el número y un punto por actividad; en computador, además qué es cada una. */
function DayCell({ date, isToday, inMonth, selected, items, names, onSelect }: {
  date: string
  isToday: boolean
  inMonth: boolean
  selected: boolean
  items: Item[]
  names: Record<Kind, { one: string; many: string }>
  onSelect: () => void
}) {
  const shown = items.length > 3 ? items.slice(0, 2) : items
  const counts = KIND_ORDER.flatMap((kind) => {
    const n = items.filter((item) => item.kind === kind).length
    return n > 0 ? [plural(n, names[kind].one, names[kind].many)] : []
  })

  return (
    <button
      type="button"
      aria-label={`${longDay(date)}: ${listOf(counts) || 'nada programado'}`}
      aria-pressed={selected}
      aria-current={isToday ? 'date' : undefined}
      onClick={onSelect}
      className={cn(
        'flex min-h-14 min-w-0 flex-col items-center gap-1 p-1 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:min-h-26 md:items-stretch md:p-1.5',
        selected ? 'bg-primary-soft' : 'bg-card hover:bg-accent',
      )}
    >
      <span
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full tabular-nums',
          isToday ? 'bg-primary font-semibold text-primary-foreground' : inMonth ? 'font-medium' : 'text-subtle-foreground',
        )}
      >
        {Number(date.slice(8))}
      </span>
      <span className="flex gap-0.5 md:hidden">
        {items.slice(0, 4).map((item) => <Dot key={`${item.kind}-${item.id}`} kind={item.kind} />)}
      </span>
      <span className="flex flex-col gap-0.5 text-left text-xs text-muted-foreground max-md:hidden">
        {shown.map((item) => (
          <span key={`${item.kind}-${item.id}`} className="flex min-w-0 items-center gap-1.5">
            <Dot kind={item.kind} />
            <span className={cn('truncate', item.kind !== 'class' && 'font-medium text-foreground')}>{item.start} {item.title}</span>
          </span>
        ))}
        {items.length > shown.length && <span className="pl-3">{items.length - shown.length} más</span>}
      </span>
    </button>
  )
}

function UpcomingList({ events }: { events: CalendarEvent[] }) {
  return (
    <ul>
      {events.map((event) => (
        <ItemRow
          key={`${event.kind}-${event.id}`}
          item={event}
          lead={formatDay(event.date)}
          sub={WEEKDAYS[weekdayOf(event.date)]}
          detail={[event.start, ...event.details].filter(Boolean).join(', ')}
        />
      ))}
    </ul>
  )
}

function ItemRow({ item, lead, sub, detail, description, action }: {
  item: Item
  /** Columna de la izquierda: la hora en un día, la fecha en la lista de próximos. */
  lead: string
  sub?: string
  detail: string
  description?: string | null
  action?: ReactNode
}) {
  const row = 'flex items-start gap-3 px-4 py-2.5 md:px-5'
  const body = (
    <>
      <span className="w-18 shrink-0 tabular-nums">
        <span className="block font-medium">{lead}</span>
        {sub && <span className="block text-muted-foreground">{sub}</span>}
      </span>
      <span className="min-w-0 flex-1 break-words">
        <span className="block font-medium">
          <Dot kind={item.kind} className="mr-2 inline-block align-middle" />
          {item.title}
        </span>
        {detail && <span className="block text-muted-foreground">{detail}</span>}
        {description && <span className="mt-1 block whitespace-pre-line text-muted-foreground"><WithLinks text={description} /></span>}
      </span>
      {action}
    </>
  )

  return (
    <li className="border-t border-row">
      {item.href ? (
        <Link href={item.href} className={cn(row, 'outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset')}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  )
}

/** Un texto con sus direcciones web convertidas en enlaces. */
function WithLinks({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>]*[^\s<>.,;:)])/).map((part, i) =>
    // Lo que calza con la expresión queda en los lugares impares.
    i % 2 === 0 ? part : (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50">
        {tournamentIdIn(part) ? 'Ver en Smoothcomp' : part.replace(/^https?:\/\/(www\.)?/, '')}
      </a>
    ))
}

function DeleteEventButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        aria-label={`Eliminar ${name}`}
        onClick={() => setOpen(true)}
        className="-my-1.5 -mr-3 size-11 p-0 text-muted-foreground md:size-8 md:-mr-2 md:-my-1"
      >
        <Trash2 />
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`¿Eliminar ${name}?`}
        description="Se borra del calendario y del portal, y no se puede recuperar."
        action="Eliminar evento"
        destructive
        run={() => deleteEvent(id)}
        done="Evento eliminado"
        failed="No se pudo eliminar el evento. Inténtalo de nuevo."
      />
    </>
  )
}
