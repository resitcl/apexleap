'use client'

import { useState } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Volver a cargar la pantalla. Solo se ve en la app instalada, que no tiene la barra del navegador. Recarga entera y no
 * con `router.refresh()`: así también llega la última versión de la app, que instalada puede pasar días abierta.
 */
export function RefreshButton({ className }: { className?: string }) {
  const [loading, setLoading] = useState(false)

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Refrescar"
      disabled={loading}
      onClick={() => { setLoading(true); location.reload() }}
      className={cn('hidden size-11 installed:flex md:size-9 [&_svg]:size-5 md:[&_svg]:size-4', className)}
    >
      <RotateCw className={loading ? 'animate-spin' : undefined} />
    </Button>
  )
}
