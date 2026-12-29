'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { WEEKDAYS, weekdayOf } from '@/components/calendar/format'
import { Badge } from '@/components/ui/badge'
import { EmptyState, RowList } from '@/components/ui/page-kit'
import { PersonAvatar } from '@/components/ui/person-avatar'
import { formatInClubZone } from '@/lib/billing-utils'
import { formatDay, plural } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface SessionGroupRecord {
  id: string
  athlete_id: string | null
  schedule_id: string | null
  checked_in_at: string
  is_valid: boolean | null
  notes: string | null
  athletes: { id: string; name: string; photo_url: string | null } | null
  schedules: { id: string; name: string } | null
}

export interface SessionGroup {
  scheduleId: string
  scheduleName: string
  /** AAAA-MM-DD en la hora del club. */
  date: string
  total: number
  valid: number
  records: SessionGroupRecord[]
}

/** Cada clase de cada día, con quiénes vinieron al abrirla. */
export function PastSessionsList({ groups, timeZone }: { groups: SessionGroup[]; timeZone: string }) {
  const [open, setOpen] = useState<string[]>([])

  if (groups.length === 0) {
    return <EmptyState title="No hay asistencia en este período" description="Aquí aparece cada clase con quienes vinieron." />
  }

  return (
    <RowList>
      {groups.map((group) => {
        const key = `${group.scheduleId}-${group.date}`
        const isOpen = open.includes(key)
        const invalid = group.total - group.valid
        return (
          <li key={key} className="border-row not-first:border-t">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={key}
              onClick={() => setOpen(isOpen ? open.filter((k) => k !== key) : [...open, key])}
              className="flex w-full items-center gap-4 px-4 py-2.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:px-5"
            >
              <span className="w-18 shrink-0">
                <span className="block font-medium">{formatDay(group.date)}</span>
                <span className="block text-muted-foreground">{WEEKDAYS[weekdayOf(group.date)]}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{group.scheduleName}</span>
                <span className="block text-muted-foreground">
                  {plural(group.total, 'asistencia', 'asistencias')}
                  {invalid > 0 && <span className="text-danger">, {plural(invalid, 'no válida', 'no válidas')}</span>}
                </span>
              </span>
              <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-subtle-foreground transition-transform', isOpen && 'rotate-180')} />
            </button>
            {isOpen && (
              <ul id={key}>
                {group.records.map((record) => {
                  const name = record.athletes?.name ?? 'Sin nombre'
                  return (
                    <li key={record.id} className="flex items-center gap-3 border-t border-row px-4 py-2 md:px-5">
                      <PersonAvatar name={name} photoUrl={record.athletes?.photo_url} />
                      <span className="min-w-0 flex-1">
                        {record.athletes
                          ? <Link href={`/dashboard/athletes/${record.athletes.id}`} className="block truncate font-medium hover:underline">{name}</Link>
                          : <span className="block font-medium">{name}</span>}
                        <span className="block text-muted-foreground">
                          {[formatInClubZone(record.checked_in_at, { hour: '2-digit', minute: '2-digit' }, timeZone), record.notes].filter(Boolean).join(', ')}
                        </span>
                      </span>
                      {!record.is_valid && <Badge variant="destructive">No válida</Badge>}
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </RowList>
  )
}
