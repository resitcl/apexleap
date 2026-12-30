'use client'

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, Search } from 'lucide-react'
import { VenuePinMap } from '@/components/venues/VenuePinMap'

interface Props {
  address: string
  city: string
  lat: string
  lng: string
  radius: string
  onAddressChange: (value: string) => void
  onCityChange: (value: string) => void
  onRadiusChange: (value: string) => void
  onLocationResolved: (location: { lat: string; lng: string }) => void
}

export function VenueLocationFields({
  address,
  city,
  lat,
  lng,
  radius,
  onAddressChange,
  onCityChange,
  onRadiusChange,
  onLocationResolved,
}: Props) {
  const [loading, setLoading] = useState(false)
  const [resolvedLabel, setResolvedLabel] = useState('')
  const [isAdjustMode, setIsAdjustMode] = useState(false)

  const searchQuery = useMemo(() => {
    return [address.trim(), city.trim()].filter(Boolean).join(', ')
  }, [address, city])

  const hasCoordinates = lat.trim() !== '' && lng.trim() !== ''
  const latNumber = hasCoordinates ? Number(lat) : null
  const lngNumber = hasCoordinates ? Number(lng) : null
  const validMap = latNumber != null && lngNumber != null && !Number.isNaN(latNumber) && !Number.isNaN(lngNumber)

  async function resolveAddress() {
    if (!searchQuery) {
      toast.error('Escribe la dirección de la sede')
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchQuery)}`)
      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error ?? 'No encontramos esa dirección. Revísala e inténtalo de nuevo.')
        return
      }

      onLocationResolved({ lat: String(data.lat), lng: String(data.lng) })
      setResolvedLabel(data.label ?? searchQuery)
    } catch {
      toast.error('No se pudo buscar la dirección. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-4 border-t pt-4">
      <div>
        <h3 className="font-medium">Ubicación</h3>
        <p className="text-muted-foreground">
          Sirve para comprobar que quien marca asistencia con el código QR está en la sede.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="address">Dirección</Label>
          <Input id="address" value={address} onChange={(e) => onAddressChange(e.target.value)} placeholder="Av. Providencia 1234" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="city">Ciudad</Label>
          <Input id="city" value={city} onChange={(e) => onCityChange(e.target.value)} placeholder="Santiago" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="radius">Distancia permitida (metros)</Label>
          <Input id="radius" type="number" min="10" max="5000" value={radius} onChange={(e) => onRadiusChange(e.target.value)} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" variant="outline" onClick={resolveAddress} disabled={loading || !searchQuery}>
          {loading ? <Loader2 className="animate-spin" /> : <Search />}
          Buscar en el mapa
        </Button>
        <p className="min-w-0 flex-1 basis-40 text-muted-foreground">
          {hasCoordinates ? resolvedLabel || 'Ubicada en el mapa' : 'Falta ubicarla en el mapa'}
        </p>
      </div>

      {validMap && (
        <div className="space-y-2">
          <VenuePinMap
            lat={latNumber}
            lng={lngNumber}
            draggable={isAdjustMode}
            onChange={onLocationResolved}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
            <span className="min-w-0 flex-1 basis-40">
              {isAdjustMode ? 'Arrastra el punto hasta la entrada de la sede.' : '¿No es el lugar exacto?'}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setIsAdjustMode((value) => !value)}>
              {isAdjustMode ? 'Listo' : 'Mover el punto'}
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a
                href={`https://www.openstreetmap.org/?mlat=${latNumber}&mlon=${lngNumber}#map=17/${latNumber}/${lngNumber}`}
                target="_blank"
                rel="noreferrer"
              >
                Abrir mapa
              </a>
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
