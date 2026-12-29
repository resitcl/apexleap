'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ClipboardCheck } from 'lucide-react'
import { toast } from 'sonner'
import { longDay } from '@/components/calendar/format'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { checkIn } from '@/lib/actions/attendance'
import { todayYmd } from '@/lib/billing-utils'
import { plural } from '@/lib/format'
import { AthletePicker } from './AthletePicker'
import { classesByProximity, type ClassOption, type ScheduleOption } from './class-options'

interface Props {
  athletes: { id: string; name: string }[]
  schedules: ScheduleOption[]
  /** `scheduleId -> athleteIds[]` con quienes ya marcaron hoy en esa clase. */
  presentBySession: Record<string, string[]>
  /** Zona horaria del club: el reloj del computador puede ir en otra. */
  timeZone: string
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
}

export function ManualCheckInButton({ athletes, schedules, presentBySession, timeZone, people }: Props) {
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState<ClassOption[]>([])
  const [scheduleId, setScheduleId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  // Sin elegir nada, la clase más cercana.
  const option = options.find((o) => o.id === scheduleId) ?? options[0]
  const present = presentBySession[option?.id ?? ''] ?? []
  const pending = selected.filter((id) => !present.includes(id))

  function openDialog() {
    setOptions(classesByProximity(schedules, timeZone))
    setOpen(true)
  }

  async function handleSubmit() {
    setLoading(true)
    const results = await Promise.allSettled(pending.map((athleteId) => checkIn({ athleteId, scheduleId: option.id })))
    setLoading(false)

    const failed = pending.filter((_, i) => results[i].status === 'rejected')
    const ok = pending.length - failed.length
    if (ok > 0) toast.success(ok === 1 ? 'Asistencia registrada' : `Asistencia registrada para ${ok} ${people}`)
    if (failed.length > 0) {
      setSelected(failed)
      toast.error(`No se pudo registrar a ${failed.length}. Revisa si ya estaban presentes e inténtalo de nuevo.`)
      return
    }
    setOpen(false)
    setSelected([])
    setScheduleId('')
  }

  return (
    <>
      <Button type="button" onClick={openDialog}>
        <ClipboardCheck />
        Tomar asistencia
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        {option ? (
          <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] flex-col overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Tomar asistencia</DialogTitle>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="attendance-class">Clase</Label>
              <select id="attendance-class" value={option.id} onChange={(e) => setScheduleId(e.target.value)} className="field w-full">
                {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              {!option.isToday && (
                <p className="text-warning">
                  Hoy no hay esta clase. La asistencia quedará con fecha de hoy, {longDay(todayYmd(timeZone))}.
                </p>
              )}
            </div>
            <AthletePicker athletes={athletes} selected={selected} onChange={setSelected} present={present} people={people} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
              <Button type="button" onClick={handleSubmit} disabled={loading || pending.length === 0}>
                {loading ? 'Registrando…' : pending.length > 0 ? `Registrar ${plural(pending.length, 'asistencia', 'asistencias')}` : 'Registrar asistencia'}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Primero crea una clase</DialogTitle>
              <DialogDescription>La asistencia se registra en una clase, y el club aún no tiene ninguna.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cerrar</Button>
              <Button asChild><Link href="/dashboard/calendar/new">Nueva clase</Link></Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
