'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useShell } from './shell-context'

/** «No existe» dentro del panel: el menú sigue ahí y ofrece por dónde seguir. */
export function NotFoundInApp() {
  const { menu, isClub, openSearch } = useShell()
  return (
    <div className="flex flex-col items-center gap-2 py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">No encontramos esta página</h1>
      <p className="max-w-sm text-muted-foreground">El enlace puede estar mal escrito, o lo que buscas ya no existe.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {isClub && <Button type="button" variant="outline" onClick={openSearch} className="max-md:h-11">Buscar</Button>}
        <Button asChild className="max-md:h-11">
          <Link href={menu.home}>Ir al inicio</Link>
        </Button>
      </div>
    </div>
  )
}
