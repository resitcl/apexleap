'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SettingSwitch } from '@/components/settings/SettingSwitch'
import { errorText } from '@/lib/error-text'
import { updateVenue } from '@/lib/actions/venues'
import { VenueLocationFields } from '@/components/venues/VenueLocationFields'

export interface EditableVenue {
  id: string
  name: string
  address: string | null
  city: string | null
  lat: number | null
  lng: number | null
  geofence_radius: number
  capacity: number | null
  is_home_venue: boolean
  opening_time: string | null
  closing_time: string | null
}

interface Props {
  venue: EditableVenue
  open: boolean
  onClose: () => void
}

export function EditVenueForm({ venue, open, onClose }: Props) {
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    name:             venue.name,
    address:          venue.address          ?? '',
    city:             venue.city             ?? '',
    lat:              venue.lat              != null ? String(venue.lat)              : '',
    lng:              venue.lng              != null ? String(venue.lng)              : '',
    geofence_radius:  String(venue.geofence_radius ?? 100),
    capacity:         venue.capacity         != null ? String(venue.capacity)         : '',
    is_home_venue:    venue.is_home_venue,
    opening_time:     venue.opening_time     ?? '',
    closing_time:     venue.closing_time     ?? '',
  })

  function set(k: string, v: string | boolean) { setForm((p) => ({ ...p, [k]: v })) }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name) { toast.error('Escribe el nombre de la sede'); return }
    if (form.address && (!form.lat || !form.lng)) { toast.error('Ubica la sede en el mapa antes de guardar'); return }
    setLoading(true)
    try {
      await updateVenue(venue.id, {
        name:            form.name,
        address:         form.address       || null,
        city:            form.city          || null,
        lat:             form.lat           ? Number(form.lat)    : null,
        lng:             form.lng           ? Number(form.lng)    : null,
        geofence_radius: Number(form.geofence_radius) || 100,
        capacity:        form.capacity      ? Number(form.capacity) : null,
        is_home_venue:   form.is_home_venue,
        opening_time:    form.opening_time  || null,
        closing_time:    form.closing_time  || null,
      })
      toast.success('Sede actualizada')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar la sede. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar sede</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="e-name">Nombre</Label>
            <Input id="e-name" required value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="e-capacity">Aforo</Label>
              <Input id="e-capacity" type="number" min="1" value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="e-open">Abre</Label>
              <Input id="e-open" type="time" value={form.opening_time} onChange={(e) => set('opening_time', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="e-close">Cierra</Label>
              <Input id="e-close" type="time" value={form.closing_time} onChange={(e) => set('closing_time', e.target.value)} />
            </div>
          </div>

          <VenueLocationFields
            address={form.address}
            city={form.city}
            lat={form.lat}
            lng={form.lng}
            radius={form.geofence_radius}
            onAddressChange={(value) => setForm((p) => ({ ...p, address: value, lat: '', lng: '' }))}
            onCityChange={(value) => setForm((p) => ({ ...p, city: value, lat: '', lng: '' }))}
            onRadiusChange={(value) => set('geofence_radius', value)}
            onLocationResolved={({ lat, lng }) => setForm((p) => ({ ...p, lat, lng }))}
          />

          <SettingSwitch
            label="Sede principal"
            description="Aparece primero en la lista."
            checked={form.is_home_venue}
            onCheckedChange={(v) => set('is_home_venue', v)}
            className="border-t pt-4"
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Guardar cambios'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
