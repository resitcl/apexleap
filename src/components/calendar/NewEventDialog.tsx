'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { CalendarPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createEvent } from '@/lib/actions/events'
import { EVENT_TYPES } from './format'

const emptyEvent = (today: string) => ({
  name: '',
  description: '',
  event_type: EVENT_TYPES[0].value,
  event_date: today,
  end_date: '',
  start_time: '',
  end_time: '',
  location: '',
  is_visible_to_athletes: true,
})

export function NewEventDialog({ today, people }: {
  /** AAAA-MM-DD en la hora del club. */
  today: string
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  // Vive fuera del diálogo: si se cierra sin querer, lo escrito sigue ahí al volver a abrirlo.
  const [form, setForm] = useState(() => emptyEvent(today))

  const set = (changes: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...changes }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim() || !form.event_date) {
      toast.error('Escribe el nombre y la fecha del evento.')
      return
    }
    setLoading(true)
    try {
      await createEvent({
        name: form.name,
        description: form.description || null,
        event_type: form.event_type,
        event_date: form.event_date,
        end_date: form.end_date || null,
        start_time: form.start_time || null,
        end_time: form.end_time || null,
        location: form.location || null,
        is_visible_to_athletes: form.is_visible_to_athletes,
      })
      toast.success('Evento creado')
      setOpen(false)
      setForm(emptyEvent(today))
    } catch {
      toast.error('No se pudo crear el evento. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <CalendarPlus />
        Nuevo evento
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuevo evento</DialogTitle>
            <DialogDescription>
              Seminarios, reuniones y otras actividades del club.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <Field id="ev-name" label="Nombre" wide>
              <Input id="ev-name" required value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej.: Seminario de técnica" />
            </Field>
            <Field id="ev-type" label="Tipo" wide>
              <select id="ev-type" value={form.event_type} onChange={(e) => set({ event_type: e.target.value })} className="field w-full">
                {EVENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </Field>
            <Field id="ev-date" label="Fecha">
              <Input id="ev-date" type="date" required value={form.event_date} onChange={(e) => set({ event_date: e.target.value })} />
            </Field>
            <Field id="ev-end-date" label="Hasta (si dura más de un día)">
              <Input id="ev-end-date" type="date" value={form.end_date} onChange={(e) => set({ end_date: e.target.value })} />
            </Field>
            <Field id="ev-start-time" label="Empieza (opcional)">
              <Input id="ev-start-time" type="time" value={form.start_time} onChange={(e) => set({ start_time: e.target.value })} />
            </Field>
            <Field id="ev-end-time" label="Termina (opcional)">
              <Input id="ev-end-time" type="time" value={form.end_time} onChange={(e) => set({ end_time: e.target.value })} />
            </Field>
            <Field id="ev-location" label="Lugar (opcional)" wide>
              <Input id="ev-location" value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="Ej.: Polideportivo municipal" />
            </Field>
            <Field id="ev-desc" label="Descripción (opcional)" wide>
              <textarea
                id="ev-desc"
                rows={3}
                value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                className="field field-area w-full resize-none"
              />
            </Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 sm:col-span-2 md:min-h-0">
              <input
                type="checkbox"
                checked={form.is_visible_to_athletes}
                onChange={(e) => set({ is_visible_to_athletes: e.target.checked })}
                className="size-4 shrink-0 accent-primary"
              />
              Mostrar en el portal de tus {people}
            </label>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
              <Button type="submit" disabled={loading}>{loading ? 'Creando…' : 'Crear evento'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function Field({ id, label, wide, children }: { id: string; label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'grid gap-1.5 sm:col-span-2' : 'grid content-start gap-1.5'}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  )
}
