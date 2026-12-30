import type { Metadata } from 'next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Página no encontrada' }

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center text-sm">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">No encontramos esta página</h1>
      <p className="max-w-sm text-muted-foreground">El enlace puede estar mal escrito o la página ya no existe.</p>
      <Button asChild className="mt-4 max-md:h-11">
        <Link href="/">Volver al inicio</Link>
      </Button>
    </main>
  )
}
