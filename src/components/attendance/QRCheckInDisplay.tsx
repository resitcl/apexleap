'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Printer } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Panel } from '@/components/ui/page-kit'

interface Venue {
  id: string
  name: string
  address: string | null
  qr_token: string | null
  lat: number | null
  geofence_radius: number | null
}

const subscribe = () => () => {}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** El código que se escanea al llegar, con su versión para imprimir. */
export function QRCheckInDisplay({ venues, people }: {
  venues: Venue[]
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
}) {
  const [venueId, setVenueId] = useState('')
  /** Códigos cambiados en esta visita: la página trae los que había al abrirla. */
  const [newTokens, setNewTokens] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState(false)
  const qrRef = useRef<HTMLDivElement>(null)
  // La dirección del sitio solo se conoce en el navegador.
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => '')

  const venue = venues.find((v) => v.id === venueId) ?? venues[0]
  if (!venue) {
    return (
      <Panel title="Código QR">
        <p className="text-muted-foreground">Crea una sede para que tus {people} marquen su asistencia con el celular.</p>
        <Button asChild variant="outline" className="mt-4"><Link href="/dashboard/venues">Ir a sedes</Link></Button>
      </Panel>
    )
  }

  const token = newTokens[venue.id] ?? venue.qr_token

  async function changeCode() {
    const res = await fetch(`/api/venues/${venue.id}/regenerate-qr`, { method: 'POST' })
    const data = await res.json()
    if (!res.ok || !data.qrToken) throw new Error(data.error)
    setNewTokens((prev) => ({ ...prev, [venue.id]: data.qrToken }))
  }

  function print() {
    const image = qrRef.current?.querySelector('canvas')?.toDataURL('image/png')
    const page = window.open('', '_blank')
    if (!image || !page) { toast.error('No se pudo abrir la impresión. Permite las ventanas emergentes e inténtalo de nuevo.'); return }
    page.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <title>Código QR de ${escapeHtml(venue.name)}</title>
  <style>
    body { font-family: system-ui, sans-serif; text-align: center; padding: 40px; }
    img { width: 300px; height: 300px; margin: 24px 0; }
    h1 { font-size: 24px; margin: 0 0 4px; }
    p { color: #555; font-size: 14px; margin: 0; }
  </style>
</head>
<body>
  <h1>${escapeHtml(venue.name)}</h1>
  ${venue.address ? `<p>${escapeHtml(venue.address)}</p>` : ''}
  <img src="${image}" alt="">
  <p>Escanea este código con tu celular para marcar tu asistencia.</p>
</body>
</html>`)
    page.document.close()
    page.onload = () => { page.print(); page.close() }
  }

  return (
    <Panel title="Código QR">
      <div className="flex flex-col items-center gap-4 text-center">
        {venues.length > 1 ? (
          <select aria-label="Sede" value={venue.id} onChange={(e) => setVenueId(e.target.value)} className="field w-full">
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        ) : (
          <p className="font-medium">{venue.name}</p>
        )}

        {token ? (
          <>
            {/* Fondo blanco también en modo oscuro: sin él la cámara no lee el código. */}
            <div ref={qrRef} className="grid size-58 place-items-center rounded-lg border bg-white">
              {origin && <QRCodeCanvas value={`${origin}/check-in/v/${token}`} size={200} level="M" marginSize={1} />}
            </div>
            <p className="max-w-xs text-muted-foreground">
              Tus {people} lo escanean con el celular al llegar.
              {venue.lat && venue.geofence_radius ? ` Funciona a menos de ${venue.geofence_radius} metros de la sede.` : ''}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" onClick={print}><Printer />Imprimir</Button>
              <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>Cambiar código</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">Esta sede aún no tiene código.</p>
            <Button type="button" variant="outline" onClick={() => setConfirming(true)}>Crear código</Button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={token ? '¿Cambiar el código QR?' : '¿Crear el código QR?'}
        description={token
          ? `El que está impreso en ${venue.name} deja de funcionar: tendrás que imprimir el nuevo.`
          : `Tus ${people} podrán escanearlo en ${venue.name} para marcar su asistencia.`}
        action={token ? 'Cambiar código' : 'Crear código'}
        destructive={!!token}
        run={changeCode}
        done={token ? 'Código cambiado. Imprime el nuevo.' : 'Código creado'}
        failed="No se pudo cambiar el código. Inténtalo de nuevo."
      />
    </Panel>
  )
}
