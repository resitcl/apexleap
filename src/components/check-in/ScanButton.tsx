'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { ScanLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

// El lector pesa: se descarga recién al tocar el botón.
const Scanner = dynamic(() => import('./Scanner').then((m) => m.Scanner), { ssr: false })

/** Abre la cámara para leer el código de la sede sin salir de la app. Con mouse no se ve: ese equipo no se lleva a la puerta. */
export function ScanButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} className={cn('h-12 text-base pointer-fine:hidden [&_svg]:size-5', className)}>
        <ScanLine />
        Escanear asistencia
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>{open && <Scanner />}</Dialog>
    </>
  )
}
