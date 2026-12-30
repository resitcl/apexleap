'use client'

import { useRef, type ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Texto con datos que se completan solos: cada botón inserta el suyo donde está el cursor. */
export function VariableTextarea({ value, onChange, variables, className, disabled, ...props }: Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
  /** Clave que se escribe entre llaves y nombre con que se muestra. */
  variables: Record<string, string>
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  function insert(key: string) {
    const el = ref.current
    if (!el) return
    const token = `{{${key}}}`
    const start = el.selectionStart
    onChange(value.slice(0, start) + token + value.slice(el.selectionEnd))
    // El cursor queda después de lo insertado, para seguir escribiendo.
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + token.length, start + token.length)
    })
  }

  return (
    <div className="space-y-2">
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={cn('field field-area w-full', className)}
        {...props}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">Insertar</span>
        {Object.entries(variables).map(([key, label]) => (
          <Button key={key} type="button" variant="outline" size="sm" disabled={disabled} onClick={() => insert(key)} className="px-2.5 font-normal md:h-7">
            {label}
          </Button>
        ))}
      </div>
    </div>
  )
}
