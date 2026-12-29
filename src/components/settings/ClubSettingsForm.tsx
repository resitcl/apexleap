'use client'

import { useId, useRef, useState } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { updateClubSettings, uploadClubLogo } from '@/lib/actions/settings'
import { normalizeClubPrimary, useBrandPrimaryFromClubSettings } from '@/lib/club-branding'
import { CLUB_LOGO_MAX_BYTES } from '@/lib/constants'
import { SelectField, TextAreaField, TextField } from './fields'
import { SettingSwitch } from './SettingSwitch'
import { SettingsBlock, useBlock } from './SettingsBlock'
import { errorText } from '@/lib/error-text'

const SPORTS = [
  'Jiu-Jitsu', 'Muay Thai', 'Boxeo', 'MMA', 'Karate', 'Taekwondo',
  'Judo', 'Lucha', 'Kickboxing', 'Fútbol', 'Básquetbol', 'Vóley',
  'Natación', 'Tenis', 'Atletismo', 'Yoga', 'Crossfit', 'Otro',
].map((sport) => ({ value: sport, label: sport }))

const TIME_ZONES = [
  { value: 'America/Santiago', label: 'Chile (Santiago)' },
  { value: 'America/Buenos_Aires', label: 'Argentina (Buenos Aires)' },
  { value: 'America/Lima', label: 'Perú (Lima)' },
  { value: 'America/Bogota', label: 'Colombia (Bogotá)' },
  { value: 'America/Mexico_City', label: 'México (Ciudad de México)' },
  { value: 'America/New_York', label: 'Estados Unidos (Nueva York)' },
]

const LOGO_MAX_MB = CLUB_LOGO_MAX_BYTES / (1024 * 1024)

type Text = string | null | undefined

type Club = {
  name?: Text
  slug?: Text
  description?: Text
  sport_type?: Text
  logo_url?: Text
  primary_color?: Text
  /** De aquí sale si el color de marca se usa en la app. */
  settings?: unknown
  country?: Text
  city?: Text
  address?: Text
  phone?: Text
  email?: Text
  website?: Text
  timezone?: Text
}

export function ClubSettingsForm({ club, canUploadLogo }: {
  club: Club
  /** Subir el logo es solo de administradores, aunque el entrenador pueda editar lo demás. */
  canUploadLogo: boolean
}) {
  return (
    <>
      <DataBlock club={club} />
      <BrandBlock club={club} canUploadLogo={canUploadLogo} />
      <ContactBlock club={club} />
    </>
  )
}

function DataBlock({ club }: { club: Club }) {
  const block = useBlock({
    name: club.name ?? '',
    slug: club.slug ?? '',
    sport_type: club.sport_type ?? '',
    description: club.description ?? '',
  })
  const { values, set } = block

  return (
    <SettingsBlock title="Datos del club" block={block} save={() => updateClubSettings(values)} done="Datos guardados">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nombre" required value={values.name} onChange={(name) => set({ name })} />
        <SelectField label="Deporte" empty="Sin elegir" options={SPORTS} value={values.sport_type} onChange={(sport_type) => set({ sport_type })} />
      </div>
      <TextField
        label="Nombre en los enlaces"
        required
        value={values.slug}
        onChange={(slug) => set({ slug: slug.toLowerCase().replace(/\s+/g, '-') })}
        hint={`Con letras, números y guiones. Tu enlace de inscripción termina en /${values.slug || 'mi-club'}/signup: si lo cambias, los que ya compartiste dejan de funcionar.`}
      />
      <TextAreaField label="Descripción" value={values.description} onChange={(description) => set({ description })} />
    </SettingsBlock>
  )
}

function BrandBlock({ club, canUploadLogo }: { club: Club; canUploadLogo: boolean }) {
  const colorId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const block = useBlock({
    logo_url: club.logo_url ?? '',
    primary_color: normalizeClubPrimary(club.primary_color),
    use_brand_primary_for_ui: useBrandPrimaryFromClubSettings(club.settings),
  })
  const { values, set } = block

  async function upload(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) { toast.error('El archivo tiene que ser una imagen'); return }
    if (file.size > CLUB_LOGO_MAX_BYTES) { toast.error(`La imagen no puede pesar más de ${LOGO_MAX_MB} MB`); return }

    setUploading(true)
    try {
      const data = new FormData()
      data.set('file', file)
      block.commit({ logo_url: await uploadClubLogo(data) })
      toast.success('Logo guardado')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo subir el logo. Inténtalo de nuevo.'))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <SettingsBlock
      title="Marca"
      description="Se ve en la app, en los correos y en la página de tu club."
      block={block}
      save={() => updateClubSettings(values)}
      done="Marca guardada"
    >
      <div className="flex items-center gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted text-xs text-muted-foreground">
          {values.logo_url
            ? <Image src={values.logo_url} alt="Logo del club" width={64} height={64} unoptimized className="size-full object-cover" />
            : 'Sin logo'}
        </div>
        {canUploadLogo && (
          <div className="min-w-0 space-y-1.5">
            <input
              ref={fileRef}
              type="file"
              aria-label="Archivo del logo"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => upload(e.target.files?.[0])}
            />
            <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Upload />
              {uploading ? 'Subiendo…' : 'Subir logo'}
            </Button>
            <p className="text-xs text-muted-foreground">PNG, JPEG o WebP de hasta {LOGO_MAX_MB} MB. Mejor si es cuadrado.</p>
          </div>
        )}
      </div>
      <TextField
        label="Enlace del logo"
        inputMode="url"
        value={values.logo_url}
        onChange={(logo_url) => set({ logo_url })}
        placeholder="https://"
        hint="Se llena solo al subir la imagen. También puedes pegar el de una que ya esté en internet."
      />
      <div className="space-y-1.5">
        <Label htmlFor={colorId}>Color</Label>
        <div className="flex gap-2">
          <input
            type="color"
            aria-label="Elegir el color"
            value={normalizeClubPrimary(values.primary_color)}
            onChange={(e) => set({ primary_color: e.target.value })}
            className="size-11 shrink-0 cursor-pointer rounded-lg border bg-background p-1 md:size-9"
          />
          <Input
            id={colorId}
            required
            pattern="#[0-9A-Fa-f]{6}"
            title="Un color como #1d4ed8"
            value={values.primary_color}
            onChange={(e) => set({ primary_color: e.target.value })}
            className="w-32"
          />
        </div>
      </div>
      <SettingSwitch
        label="Usar este color en la app"
        description="En los botones, los enlaces y lo que está seleccionado. Apagado, se usa el verde de ApexLeap."
        checked={values.use_brand_primary_for_ui}
        onCheckedChange={(use_brand_primary_for_ui) => set({ use_brand_primary_for_ui })}
      />
    </SettingsBlock>
  )
}

function ContactBlock({ club }: { club: Club }) {
  const block = useBlock({
    phone: club.phone ?? '',
    email: club.email ?? '',
    website: club.website ?? '',
    address: club.address ?? '',
    city: club.city ?? '',
    country: club.country ?? 'Chile',
    timezone: club.timezone ?? 'America/Santiago',
  })
  const { values, set } = block

  return (
    <SettingsBlock title="Contacto y ubicación" block={block} save={() => updateClubSettings(values)} done="Datos guardados">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Teléfono" type="tel" value={values.phone} onChange={(phone) => set({ phone })} placeholder="+56 9 1234 5678" />
        <TextField label="Correo" type="email" value={values.email} onChange={(email) => set({ email })} placeholder="club@ejemplo.cl" />
        <TextField label="Sitio web" inputMode="url" value={values.website} onChange={(website) => set({ website })} placeholder="https://www.miclub.cl" className="sm:col-span-2" />
        <TextField label="Dirección" value={values.address} onChange={(address) => set({ address })} className="sm:col-span-2" />
        <TextField label="Ciudad" value={values.city} onChange={(city) => set({ city })} />
        <TextField label="País" value={values.country} onChange={(country) => set({ country })} />
        <SelectField
          label="Zona horaria"
          options={TIME_ZONES}
          value={values.timezone}
          onChange={(timezone) => set({ timezone })}
          hint="Con ella se calculan los vencimientos y las clases de hoy."
          className="sm:col-span-2"
        />
      </div>
    </SettingsBlock>
  )
}
