'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Printer } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Panel } from '@/components/ui/page-kit'
import { printQr, QR_INSTRUCTIONS } from '@/lib/print-qr'

interface Venue {
  id: string
  name: string
  address: string | null
  qr_token: string | null
  lat: number | null
  geofence_radius: number | null
}

const subscribe = () => () => {}

/** El código que se escanea al llegar, con su versión para imprimir. */
export function QRCheckInDisplay({ venues, people }: {
  venues: Venue[]
  /** «alumnos», «jugadores»: como les dice el club, en minúscula. */
  people: string
}) {
  const router = useRouter()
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
  const located = !!venue.lat && !!venue.geofence_radius

  async function changeCode() {
    const res = await fetch(`/api/venues/${venue.id}/regenerate-qr`, { method: 'POST' })
    const data = await res.json()
    if (!res.ok || !data.qrToken) throw new Error(data.error)
    setNewTokens((prev) => ({ ...prev, [venue.id]: data.qrToken }))
    // Las pantallas ya vistas recuerdan el código anterior.
    router.refresh()
  }

  function print() {
    const opened = printQr(qrRef.current?.querySelector('canvas'), {
      title: venue.name,
      subtitle: venue.address,
      instructions: QR_INSTRUCTIONS,
    })
    if (!opened) toast.error('No se pudo abrir la impresión. Permite las ventanas emergentes e inténtalo de nuevo.')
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
              Tus {people} lo escanean con la cámara del celular al llegar. La primera vez escriben su RUT; después, se marca sola.
              {located && ` Funciona a menos de ${venue.geofence_radius} metros de la sede.`}
            </p>
            {!located && (
              <p className="max-w-xs text-warning">
                Falta ubicar esta sede en el mapa. Hasta entonces, el código no marca asistencia. Hazlo en{' '}
                <Link href="/dashboard/venues" className="font-medium underline underline-offset-4">Sedes</Link>.
              </p>
            )}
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
