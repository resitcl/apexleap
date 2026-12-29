import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Un campo de formulario con su nombre encima. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('grid min-w-0 content-start gap-1.5', className)}>
      <span className="leading-none font-medium">{label}</span>
      {children}
    </label>
  )
}

/** Monto en pesos, con su signo dentro del campo. */
export function MoneyInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <span className="relative block">
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">$</span>
      <input type="number" inputMode="numeric" min="0" step="1" {...props} className={cn('field w-full pl-7', className)} />
    </span>
  )
}
