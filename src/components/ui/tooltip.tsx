'use client'

import type { ReactNode } from 'react'
import { Tooltip as TooltipPrimitive } from 'radix-ui'

/** Nombre de algo que solo muestra su ícono. Con `off` no aparece: el nombre ya está escrito al lado. */
export function Tooltip({ label, off, children }: { label: ReactNode; off?: boolean; children: ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={120} skipDelayDuration={300}>
      <TooltipPrimitive.Root open={off ? false : undefined}>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side="right"
            sideOffset={10}
            className="z-50 rounded-full bg-foreground px-3 py-1.5 text-sm font-medium text-canvas shadow-float duration-150 ease-fluid animate-in fade-in-0 slide-in-from-left-1"
          >
            {label}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  )
}
