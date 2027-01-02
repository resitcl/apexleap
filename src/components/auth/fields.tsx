import type { ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export const Problem = ({ children }: { children: string }) => (children ? <p role="alert" className="text-danger">{children}</p> : null)

export function Field({ id, label, hint, value, onChange, ...input }: {
  id: string
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
} & Omit<ComponentProps<'input'>, 'id' | 'value' | 'onChange'>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={hint && `${id}-hint`} className="md:h-11" {...input} />
      {hint && <p id={`${id}-hint`} className="text-muted-foreground">{hint}</p>}
    </div>
  )
}

export const NewPassword = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
  <Field id="new-password" label="Contraseña" type="password" autoComplete="new-password" minLength={8} hint="Al menos 8 caracteres." value={value} onChange={onChange} />
)
