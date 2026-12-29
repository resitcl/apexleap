'use client'

import type { ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Panel } from '@/components/ui/page-kit'

export type PersonalData = {
  name: string
  phone: string
  birthDate: string
  emergencyContact: string
  emergencyPhone: string
}

function Field({ label, className, ...input }: { id: string; label: string } & ComponentProps<typeof Input>) {
  return (
    <div className={className}>
      <Label htmlFor={input.id} className="mb-1.5">
        {label}
        {input.required && <span aria-hidden className="-ml-1 text-danger">*</span>}
      </Label>
      <Input {...input} />
    </div>
  )
}

/** Datos de la persona y a quién avisar en una emergencia. Lo comparten la inscripción, la bienvenida y el perfil. */
export function PersonalFields({ data, onChange, required, withBirthDate = true }: {
  data: PersonalData
  onChange: (patch: Partial<PersonalData>) => void
  /** Los que no se pueden dejar vacíos. */
  required: (keyof PersonalData)[]
  withBirthDate?: boolean
}) {
  const field = (key: keyof PersonalData) => ({
    value: data[key],
    required: required.includes(key),
    onChange: (e: { target: { value: string } }) => onChange({ [key]: e.target.value }),
  })

  return (
    <>
      <Panel title="Datos personales">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="name" label="Nombre completo" autoComplete="name" className="sm:col-span-2" {...field('name')} />
          <Field
            id="phone"
            label="Teléfono"
            type="tel"
            autoComplete="tel"
            placeholder="+56 9 1234 5678"
            className={withBirthDate ? undefined : 'sm:col-span-2'}
            {...field('phone')}
          />
          {withBirthDate && <Field id="birth_date" label="Fecha de nacimiento" type="date" autoComplete="bday" {...field('birthDate')} />}
        </div>
      </Panel>

      <Panel title="Contacto de emergencia">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ec_name" label="Nombre del contacto" autoComplete="off" placeholder="Ej.: María Pérez" {...field('emergencyContact')} />
          <Field id="ec_phone" label="Teléfono del contacto" type="tel" autoComplete="off" placeholder="+56 9 8765 4321" {...field('emergencyPhone')} />
        </div>
      </Panel>
    </>
  )
}
