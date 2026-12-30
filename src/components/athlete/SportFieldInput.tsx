'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { chipClass } from '@/components/ui/page-kit'
import type { SportField } from '@/lib/sport-fields'

/** Un dato deportivo de la ficha, según su tipo. Lo comparten la inscripción, la bienvenida y el perfil. */
export function SportFieldInput({ field, value, onChange }: {
  field: SportField
  value: unknown
  onChange: (value: unknown) => void
}) {
  const help = field.helpText && <p className="text-xs text-muted-foreground">{field.helpText}</p>

  if (field.type === 'multiselect') {
    const selected = Array.isArray(value) ? (value as string[]) : []
    return (
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-sm leading-none font-medium">{field.label}</legend>
        <div className="flex flex-wrap gap-2">
          {field.options?.map((o) => {
            const on = selected.includes(o.value)
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((s) => s !== o.value) : [...selected, o.value])}
                className={chipClass(on)}
              >
                {o.label}
              </button>
            )
          })}
        </div>
        {help}
      </fieldset>
    )
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={field.key}>
        {field.label}
        {field.required && <span aria-hidden className="-ml-1 text-danger">*</span>}
      </Label>
      {field.type === 'select' ? (
        <select
          id={field.key}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value || null)}
          className="field w-full"
        >
          <option value="">Elige una opción</option>
          <Options options={field.options ?? []} />
        </select>
      ) : field.type === 'number' ? (
        <Input
          id={field.key}
          type="number"
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          value={value != null ? String(value) : ''}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        />
      ) : (
        <Input
          id={field.key}
          placeholder={field.placeholder}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value || null)}
        />
      )}
      {help}
    </div>
  )
}

/** Las opciones de una lista, separadas por título si lo tienen. */
export function Options({ options }: { options: NonNullable<SportField['options']> }) {
  const groups = [...new Set(options.map((o) => o.group))]
  return groups.map((group) => {
    const items = options.filter((o) => o.group === group).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)
    return group ? <optgroup key={group} label={group}>{items}</optgroup> : items
  })
}
