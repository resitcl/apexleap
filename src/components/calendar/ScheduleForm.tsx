'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Panel, chipClass } from '@/components/ui/page-kit'
import { createSchedule, updateSchedule } from '@/lib/actions/schedules'
import { cn } from '@/lib/utils'
import { ACCESS_RULES, WEEK, WEEKDAYS, hhmm, shortWeekday } from './format'

interface Props {
  scheduleId?: string
  venues: Array<{ id: string; name: string; city: string | null }>
  /** AAAA-MM-DD en la hora del club: desde cuándo rige una clase nueva. */
  today: string
  defaultValues?: {
    name: string
    description: string
    day_of_week: number[]
    start_time: string
    end_time: string
    start_date: string
    end_date: string
    capacity: number | null
    venue_id: string
    access_rule: string
    is_active: boolean
  }
}

export function ScheduleForm({ scheduleId, venues, today, defaultValues }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    name: '',
    description: '',
    day_of_week: [1, 3, 5],
    start_date: today,
    end_date: '',
    venue_id: '',
    access_rule: 'subscription',
    is_active: true,
    ...defaultValues,
    start_time: hhmm(defaultValues?.start_time ?? '08:00'),
    end_time: hhmm(defaultValues?.end_time ?? '09:30'),
    capacity: String(defaultValues?.capacity ?? ''),
  })

  const set = (changes: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...changes }))

  function toggleDay(day: number) {
    const days = form.day_of_week
    set({ day_of_week: days.includes(day) ? days.filter((d) => d !== day) : [...days, day] })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name) { toast.error('Escribe el nombre de la clase.'); return }
    if (form.day_of_week.length === 0) { toast.error('Elige al menos un día.'); return }
    if (!form.start_time || !form.end_time) { toast.error('Indica a qué hora empieza y a qué hora termina.'); return }
    if (form.start_time >= form.end_time) { toast.error('La hora de término tiene que ser después de la de inicio.'); return }

    setLoading(true)
    try {
      const payload = {
        name: form.name,
        description: form.description || undefined,
        day_of_week: form.day_of_week,
        start_time: form.start_time,
        end_time: form.end_time,
        start_date: form.start_date,
        end_date: form.end_date || null,
        capacity: form.capacity ? Number(form.capacity) : null,
        venue_id: form.venue_id || null,
        access_rule: form.access_rule as 'open' | 'subscription' | 'profile',
        is_active: form.is_active,
      }
      if (scheduleId) await updateSchedule(scheduleId, payload)
      else await createSchedule(payload)
      toast.success(scheduleId ? 'Clase guardada' : 'Clase creada')
      router.push('/dashboard/calendar')
    } catch {
      toast.error('No se pudo guardar la clase. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-xl flex-col gap-6">
      <Panel title="Datos de la clase">
        <div className="grid gap-4">
          <Field id="name" label="Nombre">
            <Input id="name" required value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej.: Principiantes" />
          </Field>
          <Field id="description" label="Descripción (opcional)">
            <textarea
              id="description"
              rows={2}
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
              className="field field-area w-full resize-none"
            />
          </Field>
          <Field id="venue_id" label="Sede" help="Define qué código QR sirve para marcar asistencia y desde dónde se puede marcar.">
            <select id="venue_id" value={form.venue_id} onChange={(e) => set({ venue_id: e.target.value })} className="field w-full">
              <option value="">Sin sede</option>
              {venues.map((venue) => (
                <option key={venue.id} value={venue.id}>{[venue.name, venue.city].filter(Boolean).join(', ')}</option>
              ))}
            </select>
          </Field>
        </div>
      </Panel>

      <Panel title="Horario">
        <div className="grid grid-cols-2 gap-4">
          <div role="group" aria-labelledby="days" className="col-span-2 grid gap-1.5">
            <span id="days" className="leading-none font-medium">Días</span>
            <div className="grid grid-cols-7 gap-1.5 md:flex">
              {WEEK.map((day) => {
                const active = form.day_of_week.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={WEEKDAYS[day]}
                    aria-pressed={active}
                    onClick={() => toggleDay(day)}
                    className={cn(chipClass(active), 'justify-center max-md:px-0')}
                  >
                    {shortWeekday(day)}
                  </button>
                )
              })}
            </div>
          </div>
          <Field id="start_time" label="Empieza">
            <Input id="start_time" type="time" required value={form.start_time} onChange={(e) => set({ start_time: e.target.value })} />
          </Field>
          <Field id="end_time" label="Termina">
            <Input id="end_time" type="time" required value={form.end_time} onChange={(e) => set({ end_time: e.target.value })} />
          </Field>
          <Field id="start_date" label="Desde">
            <Input id="start_date" type="date" required value={form.start_date} onChange={(e) => set({ start_date: e.target.value })} />
          </Field>
          <Field id="end_date" label="Hasta (opcional)">
            <Input id="end_date" type="date" value={form.end_date} onChange={(e) => set({ end_date: e.target.value })} />
          </Field>
        </div>
      </Panel>

      <Panel title="Cupo y acceso">
        <p className="mb-4 text-muted-foreground">Son una referencia para tu equipo: no impiden registrar la asistencia de nadie.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="access_rule" label="Acceso">
            <select id="access_rule" value={form.access_rule} onChange={(e) => set({ access_rule: e.target.value })} className="field w-full">
              {Object.entries(ACCESS_RULES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field id="capacity" label="Cupo (opcional)">
            <Input id="capacity" type="number" inputMode="numeric" min="1" value={form.capacity} onChange={(e) => set({ capacity: e.target.value })} placeholder="Sin límite" />
          </Field>
          {/* Una clase nueva nace activa: inactiva no se vería en ninguna parte. */}
          {scheduleId && (
            <label className="flex cursor-pointer gap-3 sm:col-span-2">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-primary" />
              <span>
                <span className="block font-medium">Activa</span>
                <span className="block text-muted-foreground">Si la desmarcas, desaparece del calendario y del portal.</span>
              </span>
            </label>
          )}
        </div>
      </Panel>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : scheduleId ? 'Guardar cambios' : 'Crear clase'}</Button>
      </div>
    </form>
  )
}

function Field({ id, label, help, children }: { id: string; label: string; help?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  )
}
