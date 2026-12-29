'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createCoach, updateCoach, type CoachInput } from '@/lib/actions/finances'
import { errorText } from '@/lib/error-text'
import { Field, MoneyInput } from './Field'
import { SALARY_TYPES } from './labels'

export interface PaidPerson {
  id: string
  name: string
  email: string | null
  phone: string | null
  specialty: string | null
  salary_type: string | null
  salary_amount: number | null
  is_active: boolean
}

export function NewPersonButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Agregar persona</Button>
      <PersonDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function EditPersonButton({ person }: { person: PaidPerson }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar a ${person.name}`} onClick={() => setOpen(true)} className="max-md:size-11">
        <Pencil />
      </Button>
      <PersonDialog person={person} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Agrega a alguien que recibe un sueldo del club o, si recibe una persona, la corrige. */
function PersonDialog({ person, open, onClose }: { person?: PaidPerson; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <PersonForm person={person} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function PersonForm({ person, onClose }: { person?: PaidPerson; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [active, setActive] = useState(person?.is_active ?? true)
  const [form, setForm] = useState({
    name: person?.name ?? '',
    email: person?.email ?? '',
    phone: person?.phone ?? '',
    specialty: person?.specialty ?? '',
    salary_type: person?.salary_type ?? 'fixed',
    salary_amount: person?.salary_amount != null ? String(person.salary_amount) : '',
  })

  const field = (name: keyof typeof form) => ({
    name,
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [name]: e.target.value })),
  })

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const input = {
      name: form.name.trim(),
      email: form.email || undefined,
      phone: form.phone || null,
      specialty: form.specialty || null,
      salary_type: form.salary_type as CoachInput['salary_type'],
      salary_amount: form.salary_amount ? Number(form.salary_amount) : null,
      is_active: active,
    }
    try {
      if (person) await updateCoach(person.id, input)
      else await createCoach(input)
      toast.success(person ? 'Datos actualizados' : 'Persona agregada')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudieron guardar los datos. Revísalos e inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{person ? 'Editar persona' : 'Agregar persona'}</DialogTitle>
        <DialogDescription>
          Es para llevar sus pagos: no le da acceso a la app. Si tu página web muestra al equipo, aparece ahí con su nombre y especialidad.
        </DialogDescription>
      </DialogHeader>
      <Field label="Nombre">
        <input {...field('name')} required minLength={2} autoComplete="off" className="field w-full" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
        <Field label="Correo (opcional)">
          <input {...field('email')} type="email" autoComplete="off" className="field w-full" />
        </Field>
        <Field label="Teléfono (opcional)">
          <input {...field('phone')} type="tel" autoComplete="off" placeholder="+56 9 1234 5678" className="field w-full" />
        </Field>
      </div>
      <Field label="Especialidad (opcional)">
        <input {...field('specialty')} placeholder="Ej.: Preparación física" className="field w-full" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
        <Field label="Cómo se le paga">
          <select {...field('salary_type')} className="field w-full">
            {SALARY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        {form.salary_type === 'percentage' ? (
          <Field label="Porcentaje">
            <span className="relative block">
              <input {...field('salary_amount')} type="number" inputMode="numeric" min="0" step="any" className="field w-full pr-8" />
              <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">%</span>
            </span>
          </Field>
        ) : (
          <Field label={form.salary_type === 'per_session' ? 'Monto por clase' : 'Monto al mes'}>
            <MoneyInput {...field('salary_amount')} />
          </Field>
        )}
      </div>
      {person && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 md:min-h-0">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 shrink-0 accent-primary" />
          <span className="font-medium">Sigue trabajando en el club</span>
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : person ? 'Guardar' : 'Agregar persona'}</Button>
      </DialogFooter>
    </form>
  )
}
