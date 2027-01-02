'use client'

import { Button } from '@/components/ui/button'

/** Vuelve cargando de nuevo: la app recuerda por un rato las pantallas vistas, y la cuenta de clases recién cambió. */
export function HomeButton({ href }: { href: string }) {
  return (
    <div className="mt-2 flex justify-center">
      <Button type="button" variant="outline" onClick={() => window.location.assign(href)} className="h-11 w-full">Ir al inicio</Button>
    </div>
  )
}
