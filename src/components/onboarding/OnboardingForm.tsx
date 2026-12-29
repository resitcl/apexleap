'use client'

import { useState } from 'react'
import { unstable_rethrow } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClubForUser } from '@/lib/actions/onboarding'
import { errorText } from '@/lib/error-text'

const SPORT_TYPES = [
  'Jiu-Jitsu', 'Muay Thai', 'Boxeo', 'MMA', 'Karate', 'Taekwondo',
  'Judo', 'Kickboxing', 'Fútbol', 'Básquetbol', 'Vóley',
  'Natación', 'Tenis', 'Yoga', 'Crossfit', 'Otro',
]

export function OnboardingForm() {
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    name: '', slug: '', sport_type: '', country: 'Chile', city: '', timezone: 'America/Santiago',
  })

  function handleNameChange(value: string) {
    const slug = value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 50)
    setForm((p) => ({ ...p, name: value, slug }))
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Escribe el nombre del club'); return }
    if (!form.slug.trim()) { toast.error('Escribe el nombre que irá en los enlaces'); return }
    setLoading(true)
    try {
      await createClubForUser({
        name: form.name, slug: form.slug,
        sport_type: form.sport_type || undefined,
        country: form.country, city: form.city || undefined, timezone: form.timezone,
      })
    } catch (err) {
      // Con el club creado, la acción lleva al panel: Next lo avisa como un error, y no hay que mostrarlo.
      unstable_rethrow(err)
      toast.error(errorText(err, 'No pudimos crear el club. Vuelve a intentarlo.'))
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleCreate} className="flex flex-col gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="name">Nombre del club</Label>
        <Input id="name" required autoFocus value={form.name} onChange={(e) => handleNameChange(e.target.value)} placeholder="Ej.: Academia Los Andes" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="sport_type">Deporte</Label>
          <select id="sport_type" required value={form.sport_type} onChange={(e) => setForm((p) => ({ ...p, sport_type: e.target.value }))} className="field w-full">
            <option value="">Elige una opción</option>
            {SPORT_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="city">Ciudad (opcional)</Label>
          <Input id="city" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} placeholder="Ej.: Santiago" />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="slug">Nombre en los enlaces</Label>
        <Input
          id="slug"
          required
          aria-describedby="slug-hint"
          value={form.slug}
          onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
          placeholder="mi-club"
        />
        <p id="slug-hint" className="text-muted-foreground">
          Con letras, números y guiones. Tu enlace de inscripción terminará en /{form.slug || 'mi-club'}/signup.
        </p>
      </div>
      <Button type="submit" className="h-11 sm:self-start" disabled={loading}>{loading ? 'Creando tu club…' : 'Crear club'}</Button>
    </form>
  )
}
