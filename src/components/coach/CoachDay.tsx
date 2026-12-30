'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown, CircleX } from 'lucide-react'
import { toast } from 'sonner'
import { Belt } from '@/components/athlete/belt-visual'
import { hhmm } from '@/components/calendar/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Panel, StatStrip } from '@/components/ui/page-kit'
import { PersonAvatar } from '@/components/ui/person-avatar'
import { RowMenu } from '@/components/ui/row-menu'
import { checkIn, markAttendanceInvalid } from '@/lib/actions/attendance'
import { parseTimeToMinutes } from '@/lib/attendance/clubCheckIn'
import { rankName, stepName, type BeltProgress, type Rank } from '@/lib/belt-progression'
import { plural } from '@/lib/format'
import { plain } from '@/lib/search-text'
import { cn } from '@/lib/utils'

interface Person {
  id: string
  name: string
  photo_url: string | null
  health_status: string | null
  /** Verde puede entrenar, amarillo está en observación y rojo no puede, por lesión o por un pago vencido. */
  semaforo: 'green' | 'yellow' | 'red'
  /** Solo en jiu-jitsu. */
  rank?: Rank | null
  progress?: BeltProgress | null
}

interface TodayClass {
  id: string
  name: string
  start_time: string
  end_time: string
  capacity: number | null
}

interface Attendance {
  id: string
  athlete_id: string
  schedule_id: string | null
  is_valid: boolean | null
}

const reason = (person: Person) => (person.health_status === 'injured' ? 'Lesión' : 'Pago vencido')

/** Lo que el profesor quiere saber en clase: a quién ya puede graduar y a quién le falta muy poco. */
function graduationNote({ progress }: Person): string | null {
  if (progress?.ready) return `Listo para su ${stepName(progress.next)}`
  if (progress?.isNear) return progress.next.left === 1 ? 'Le falta 1 clase' : `Le faltan ${progress.next.left} clases`
  return null
}

/** El día del profesor: la asistencia de la clase que toca y quiénes pueden entrenar. */
export function CoachDay({ people, classes, attendance, nextClassId, minutesNow, peopleLabel }: {
  people: Person[]
  classes: TodayClass[]
  /** La de hoy, de todas las clases. */
  attendance: Attendance[]
  nextClassId: string | null
  /** Minutos desde la medianoche en la hora del club. */
  minutesNow: number
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  peopleLabel: string
}) {
  const [records, setRecords] = useState(attendance)
  const hasStarted = (c: TodayClass) => parseTimeToMinutes(c.start_time) <= minutesNow
  const hasEnded = (c: TodayClass) => parseTimeToMinutes(c.end_time) <= minutesNow
  const isRunning = (c: TodayClass) => hasStarted(c) && !hasEnded(c)

  // Parte en la que está en curso o, si no hay, en la próxima.
  const [classId, setClassId] = useState(() => classes.find(isRunning)?.id ?? nextClassId)
  const current = classes.find((c) => c.id === classId)

  /** La asistencia de una clase. La que quedó sin clase cuenta en todas. */
  const recordsOf = (c: TodayClass) => records.filter((r) => r.schedule_id === c.id || !r.schedule_id)
  const countPresent = (list: Attendance[]) => {
    const ids = new Set(list.filter((r) => r.is_valid).map((r) => r.athlete_id))
    return people.filter((p) => ids.has(p.id)).length
  }

  const cannot = people.filter((p) => p.semaforo === 'red')
  const watch = people.filter((p) => p.semaforo === 'yellow')
  const can = people.filter((p) => p.semaforo === 'green')
  const presentIds = new Set(records.filter((r) => r.is_valid).map((r) => r.athlete_id))
  const cannotButPresent = cannot.filter((p) => presentIds.has(p.id)).length

  const groups = (
    <>
      <Group id="no-pueden" title="No pueden entrenar" people={cannot} presentIds={presentIds} detail={reason} />
      <Group id="en-observacion" title="En observación" people={watch} presentIds={presentIds} />
      <Group id="pueden" title="Pueden entrenar" people={can} presentIds={presentIds} closed />
    </>
  )

  return (
    <>
      <StatStrip
        stats={[
          { label: 'Pueden entrenar', value: can.length },
          { label: 'En observación', value: watch.length, href: watch.length > 0 ? '#en-observacion' : undefined },
          {
            label: 'No pueden entrenar',
            value: cannot.length,
            hint: cannotButPresent > 0 && `${plural(cannotButPresent, 'está presente', 'están presentes')} hoy`,
            tone: cannotButPresent > 0 ? 'danger' : undefined,
            href: cannot.length > 0 ? '#no-pueden' : undefined,
          },
          { label: 'Presentes hoy', value: countPresent(records), href: '/dashboard/attendance' },
        ]}
      />

      {current ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
          <Panel title="Clases de hoy" flush className="lg:col-start-2">
            <ul>
              {classes.map((c) => {
                const present = countPresent(recordsOf(c))
                const detail = [hasEnded(c) && 'Terminó', present > 0 && plural(present, 'presente', 'presentes')].filter(Boolean).join(', ')
                return (
                  <li key={c.id} className="border-t border-row">
                    <button
                      type="button"
                      aria-pressed={c.id === current.id}
                      onClick={() => setClassId(c.id)}
                      className={cn(
                        'flex w-full items-center gap-4 px-4 py-2.5 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5',
                        c.id === current.id ? 'bg-primary-soft' : 'hover:bg-accent',
                      )}
                    >
                      <span className="w-14 shrink-0 tabular-nums">
                        <span className="block font-medium">{hhmm(c.start_time)}</span>
                        <span className="block text-muted-foreground">a {hhmm(c.end_time)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium break-words">{c.name}</span>
                        {detail && <span className="block text-muted-foreground">{detail}</span>}
                      </span>
                      {isRunning(c) && <Badge variant="success">En curso</Badge>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </Panel>

          <ClassAttendance
            key={current.id}
            current={current}
            people={people}
            records={recordsOf(current)}
            present={countPresent(recordsOf(current))}
            onChange={(record) => setRecords((prev) => [...prev.filter((r) => r.id !== record.id), record])}
            peopleLabel={peopleLabel}
          />

          <div className="flex min-w-0 flex-col gap-6 lg:col-start-2">{groups}</div>
        </div>
      ) : (
        <>
          <Panel title="Clases de hoy"><p className="text-muted-foreground">Hoy no hay clases.</p></Panel>
          {groups}
        </>
      )}
    </>
  )
}

/** Todas las personas del club, para marcar a quienes llegan. */
function ClassAttendance({ current, people, records, present, onChange, peopleLabel }: {
  current: TodayClass
  people: Person[]
  records: Attendance[]
  present: number
  onChange: (record: Attendance) => void
  peopleLabel: string
}) {
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState<string[]>([])
  const shown = people.filter((p) => plain(p.name).includes(plain(search)))

  async function save(personId: string, action: () => Promise<Attendance>, failed: string) {
    setSaving((prev) => [...prev, personId])
    try {
      onChange(await action())
    } catch {
      toast.error(failed)
    } finally {
      setSaving((prev) => prev.filter((id) => id !== personId))
    }
  }

  const mark = (person: Person) => save(
    person.id,
    async () => ({ id: (await checkIn({ athleteId: person.id, scheduleId: current.id })).id, athlete_id: person.id, schedule_id: current.id, is_valid: true }),
    `No se pudo marcar a ${person.name}. Recarga la página: puede que ya estuviera presente.`,
  )

  const invalidate = (record: Attendance) => save(
    record.athlete_id,
    async () => { await markAttendanceInvalid({ attendanceId: record.id }); return { ...record, is_valid: false } },
    'No se pudo cambiar la asistencia. Inténtalo de nuevo.',
  )

  return (
    <Panel
      flush
      title={`Asistencia de ${current.name}`}
      aside={
        <span aria-live="polite" className="text-muted-foreground tabular-nums">
          {plural(present, 'presente', 'presentes')}{current.capacity ? `, ${plural(current.capacity, 'cupo', 'cupos')}` : ''}
        </span>
      }
      className="lg:col-start-1 lg:row-span-2 lg:row-start-1"
    >
      {people.length > 8 && (
        <div className="px-4 pb-3 md:px-5">
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label={`Buscar ${peopleLabel}`} placeholder="Buscar por nombre" />
        </div>
      )}
      <ul>
        {shown.map((person) => {
          const own = records.filter((r) => r.athlete_id === person.id)
          const record = own.find((r) => r.is_valid) ?? own[0]
          const isSaving = saving.includes(person.id)
          const note = graduationNote(person)
          return (
            <li key={person.id} className="flex min-h-13 items-center gap-3 border-t border-row px-4 py-1.5 md:px-5">
              <PersonAvatar name={person.name} photoUrl={person.photo_url} />
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{person.name}</p>
                {person.rank && (
                  <p className="flex flex-wrap items-center gap-x-2">
                    <Belt {...person.rank} small label={`Cinturón ${rankName(person.rank).toLowerCase()}`} />
                    {note && <span className={person.progress?.ready ? 'text-success' : 'text-muted-foreground'}>{note}</span>}
                  </p>
                )}
                {person.semaforo === 'red' && <p className="text-danger">No puede entrenar: {reason(person).toLowerCase()}</p>}
                {person.semaforo === 'yellow' && <p className="text-warning">En observación</p>}
              </div>
              {record ? (
                <>
                  {record.is_valid ? <Badge variant="success">Presente</Badge> : <Badge variant="destructive">No válida</Badge>}
                  {record.is_valid && (
                    <RowMenu
                      label={`Corregir la asistencia de ${person.name}`}
                      items={[{ label: 'Marcar como no válida', icon: CircleX, onSelect: () => invalidate(record), disabled: isSaving, destructive: true }]}
                    />
                  )}
                </>
              ) : person.semaforo !== 'red' && (
                <Button type="button" variant="outline" aria-label={`Marcar presente a ${person.name}`} onClick={() => mark(person)} disabled={isSaving}>
                  {isSaving ? 'Marcando…' : 'Marcar'}
                </Button>
              )}
            </li>
          )
        })}
        {shown.length === 0 && (
          <li className="border-t border-row px-4 py-6 text-center text-muted-foreground md:px-5">No hay nadie con ese nombre.</li>
        )}
      </ul>
    </Panel>
  )
}

/** Personas en un mismo estado. La lista de quienes pueden entrenar parte cerrada: es la más larga y la que menos se consulta. */
function Group({ id, title, people, presentIds, detail, closed }: {
  id: string
  title: string
  people: Person[]
  presentIds: Set<string>
  detail?: (person: Person) => ReactNode
  closed?: boolean
}) {
  if (people.length === 0) return null
  return (
    <details id={id} open={!closed} className="group overflow-hidden rounded-xl border bg-card">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 px-4 py-2.5 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5 [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 flex-1 text-base font-semibold">
          {title} <span className="font-normal text-subtle-foreground tabular-nums">{people.length}</span>
        </h2>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ul>
        {people.map((person) => (
          <li key={person.id} className="border-t border-row">
            <Link
              href={`/dashboard/athletes/${person.id}`}
              className="flex min-h-11 items-center gap-3 px-4 py-2 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{person.name}</span>
                {detail && <span className="block text-muted-foreground">{detail(person)}</span>}
              </span>
              {presentIds.has(person.id) && <Badge variant={person.semaforo === 'red' ? 'warning' : 'success'}>Presente hoy</Badge>}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  )
}
