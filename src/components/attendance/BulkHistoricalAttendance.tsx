'use client'

import { useState } from 'react'
import { History } from 'lucide-react'
import { toast } from 'sonner'
import { longDay, timeRange } from '@/components/calendar/format'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { bulkCheckIn } from '@/lib/actions/attendance'
import { addDaysYmd } from '@/lib/billing-utils'
import { plural } from '@/lib/format'
import { AthletePicker } from './AthletePicker'

interface Props {
  athletes: { id: string; name: string }[]
  schedules: { id: string; name: string; start_time: string; end_time: string }[]
  /** AAAA-MM-DD en la hora del club. */
  today: string
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
}

/** Asistencia de un día que ya pasó, para varias personas a la vez. */
export function BulkHistoricalAttendance({ athletes, schedules, today, people }: Props) {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(() => addDaysYmd(today, -1))
  const [scheduleId, setScheduleId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  async function handleSubmit() {
    setLoading(true)
    try {
      const { count, skipped } = await bulkCheckIn({ athleteIds: selected, date, scheduleId })
      toast.success(
        `${plural(count, 'asistencia registrada', 'asistencias registradas')} el ${longDay(date)}` +
        (skipped > 0 ? `. ${skipped === 1 ? 'Una ya estaba' : `Otras ${skipped} ya estaban`}.` : ''),
      )
      setOpen(false)
      setSelected([])
    } catch {
      toast.error('No se registró nada. Revisa la fecha y si ya tenían la asistencia de esa clase.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <History />
        Registrar asistencia pasada
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] flex-col overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Registrar asistencia pasada</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="past-date">Fecha</Label>
              <Input id="past-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="past-class">Clase</Label>
              <select id="past-class" value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} className="field w-full">
                <option value="">Elige una clase</option>
                {schedules.map((s) => <option key={s.id} value={s.id}>{s.name}, {timeRange(s.start_time, s.end_time)}</option>)}
              </select>
            </div>
          </div>
          <AthletePicker athletes={athletes} selected={selected} onChange={setSelected} people={people} withSelectAll />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
            <Button type="button" onClick={handleSubmit} disabled={loading || !date || !scheduleId || selected.length === 0}>
              {loading ? 'Registrando…' : selected.length > 0 ? `Registrar ${plural(selected.length, 'asistencia', 'asistencias')}` : 'Registrar asistencia'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
