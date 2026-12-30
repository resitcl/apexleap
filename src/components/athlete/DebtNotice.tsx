'use client'

import { usePathname } from 'next/navigation'
import { Callout } from '@/components/ui/page-kit'

/** Aviso de pago atrasado en todo el portal, menos en el inicio, que ya lo muestra con su botón. */
export function DebtNotice({ message }: { message: string | null }) {
  const pathname = usePathname()
  if (!message || pathname === '/dashboard/athlete') return null
  return (
    <div role="alert" className="mb-6">
      <Callout tone="danger" className="font-medium">{message}</Callout>
    </div>
  )
}
