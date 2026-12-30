'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { SettingSwitch } from '@/components/settings/SettingSwitch'
import { errorText } from '@/lib/error-text'
import { createVenue } from '@/lib/actions/venues'
import { VenueLocationFields } from '@/components/venues/VenueLocationFields'
import { Plus } from 'lucide-react'

const EMPTY = {
  name: '', address: '', city: '',
  lat: '', lng: '',
  geofence_radius: '100',
  capacity: '',
  is_home_venue: false,
}

export function NewVenueForm() {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(EMPTY)

  function set(k: string, v: string | boolean) { setForm((p) => ({ ...p, [k]: v })) }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name) { toast.error('Escribe el nombre de la sede'); return }
    if (form.address && (!form.lat || !form.lng)) { toast.error('Ubica la sede en el mapa antes de guardar'); return }
    setLoading(true)
    try {
      await createVenue({
        name: form.name,
        address: form.address || null,
        city: form.city || null,
        lat: form.lat ? Number(form.lat) : null,
        lng: form.lng ? Number(form.lng) : null,
        geofence_radius: Number(form.geofence_radius) || 100,
        capacity: form.capacity ? Number(form.capacity) : null,
        is_home_venue: form.is_home_venue,
        is_active: true,
      })
      toast.success('Sede creada')
      setOpen(false)
      setForm(EMPTY)
    } catch (err) {
      toast.error(errorText(err, 'No se pudo crear la sede. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus />Nueva sede</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva sede</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="name">Nombre</Label>
              <Input id="name" required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej.: Gimnasio central" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="capacity">Aforo (opcional)</Label>
              <Input id="capacity" type="number" min="1" value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
            </div>
          </div>

          <VenueLocationFields
            address={form.address}
            city={form.city}
            lat={form.lat}
            lng={form.lng}
            radius={form.geofence_radius}
            onAddressChange={(value) => set('address', value)}
            onCityChange={(value) => set('city', value)}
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
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Creando…' : 'Crear sede'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
