'use client'

import { useId, type ReactNode } from 'react'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

/** Un ajuste que se activa o desactiva: el texto a la izquierda y el interruptor a la derecha. */
export function SettingSwitch({ label, description, checked, onCheckedChange, disabled, className }: {
  label: ReactNode
  description?: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('flex min-h-11 items-center gap-4', className)}>
      {/* El texto también activa el interruptor: en celular es más fácil de tocar. */}
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block font-medium">{label}</span>
        {description && <span className="block text-muted-foreground">{description}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
    </div>
  )
}
