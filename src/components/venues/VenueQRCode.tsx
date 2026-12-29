'use client'

import { useRef } from 'react'
import { Download, Printer } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { printQr } from '@/lib/print-qr'

interface Props {
  venueId: string
  venueName: string
  clubName: string
  clubSlug: string
}

export function VenueQRCode({ venueId, venueName, clubName, clubSlug }: Props) {
  const printRef = useRef<HTMLDivElement>(null)
  
  // URL fija que reconoce el día automáticamente
  const checkInUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}/check-in/venue/${venueId}`
    : `/check-in/venue/${venueId}`

  function handlePrint() {
    const opened = printQr(printRef.current?.querySelector('canvas'), {
      title: venueName,
      subtitle: clubName,
      instructions: 'Escanea este código con tu celular y escribe tu RUT para marcar tu asistencia.',
    })
    if (!opened) toast.error('No se pudo abrir la impresión. Permite las ventanas emergentes e inténtalo de nuevo.')
  }

  function handleDownload() {
    const canvas = printRef.current?.querySelector('canvas')
    if (!canvas) return
    
    const link = document.createElement('a')
    link.download = `qr-${clubSlug}-${venueName.toLowerCase().replace(/\s+/g, '-')}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  return (
    <div className="space-y-4">
      {/* Fondo blanco también en modo oscuro: sin él la cámara no lee el código. */}
      <div ref={printRef} className="flex justify-center rounded-lg border bg-white p-6">
        <QRCodeCanvas
          value={checkInUrl}
          size={200}
          level="H"
          marginSize={2}
          imageSettings={{
            src: '/logo.png',
            height: 30,
            width: 30,
            excavate: true,
          }}
        />
      </div>

      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={handleDownload}>
          <Download />
          Descargar
        </Button>
        <Button type="button" className="flex-1" onClick={handlePrint}>
          <Printer />
          Imprimir
        </Button>
      </div>
    </div>
  )
}
