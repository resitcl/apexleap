'use client'

import { useId, type ComponentProps, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Base = {
  label: ReactNode
  /** Ayuda debajo del campo: para qué sirve o qué pasa si se cambia. */
  hint?: ReactNode
  className?: string
}

function Field({ id, label, hint, className, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Campo de texto con su etiqueta. `aside` va a la derecha, por ejemplo un botón para ver la clave. */
export function TextField({ label, hint, className, onChange, aside, ...input }: Base & Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
  aside?: ReactNode
}) {
  const id = useId()
  const field = <Input {...input} id={id} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} />
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      {aside ? <div className="flex gap-2">{field}{aside}</div> : field}
    </Field>
  )
}

export function TextAreaField({ label, hint, className, onChange, ...area }: Base & Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <textarea rows={3} {...area} id={id} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} className="field field-area w-full" />
    </Field>
  )
}

export function SelectField({ label, hint, className, options, empty, value, onChange }: Base & {
  options: readonly { value: string; label: string }[]
  /** Texto de la opción vacía. Sin él, siempre hay una elegida. */
  empty?: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  // Un valor guardado que no está en la lista se agrega: si no, el campo mostraría otra cosa.
  const missing = value && !options.some((o) => o.value === value)
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <select id={id} value={value} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} className="field w-full">
        {empty && <option value="">{empty}</option>}
        {missing && <option value={value}>{value}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  )
}

/** Elegir una entre pocas opciones, cada una con lo que significa. */
export function RadioField<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly { value: T; label: ReactNode; hint?: ReactNode }[]
  /** Vacío: todavía no se elige, y hay que hacerlo para guardar. */
  value: T | ''
  onChange: (value: T) => void
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm leading-none font-medium">{label}</legend>
      <div className="divide-y divide-row overflow-hidden rounded-lg border">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-accent has-[:checked]:bg-primary-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 has-[:focus-visible]:ring-inset">
            <input
              type="radio"
              name={name}
              required
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary outline-none"
            />
            <span className="min-w-0">
              <span className="block font-medium">{o.label}</span>
              {o.hint && <span className="block text-muted-foreground">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
