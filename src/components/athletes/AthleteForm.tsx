'use client'

import { useState, type ComponentProps, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { SportFieldInput } from '@/components/athlete/SportFieldInput'
import { MartialArtsTournamentHistory } from '@/components/athletes/MartialArtsTournamentHistory'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Panel } from '@/components/ui/page-kit'
import { createAthlete, updateAthlete, type AthleteInput } from '@/lib/actions/athletes'
import { isBjj, isRankField } from '@/lib/belt-progression'
import { errorText } from '@/lib/error-text'
import { competitorDefaults } from '@/lib/martial-arts-tournament-results'
import {
  cleanTournamentHistoryEntries,
  getSportConfig,
  isMartialArtsAcademySport,
  parseTournamentHistory,
  type TournamentHistoryEntry,
} from '@/lib/sport-fields'
import { cn } from '@/lib/utils'

type TechnicalMeta = Record<string, unknown>

const formSchema = z.object({
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().email('Escribe un correo válido').optional().or(z.literal('')),
  phone: z.string().optional(),
  document_number: z.string().optional(),
  birth_date: z.string().optional(),
  emergency_contact: z.string().optional(),
  emergency_phone: z.string().optional(),
  notes: z.string().optional(),
  health_status: z.enum(['healthy', 'injured', 'observation']),
  status: z.enum(['active', 'inactive', 'suspended']),
  jersey_number: z.number().int().min(1).max(999).nullable().optional(),
  category: z.string().min(1).default('General'),
  category_id: z.string().uuid().nullable().optional(),
})

type FormValues = z.infer<typeof formSchema>

/** Alta y edición de la ficha completa. */
export function AthleteForm({ athleteId, defaultValues, categories, sportType, person, defaultTechnicalMeta }: {
  athleteId?: string
  defaultValues?: Partial<FormValues>
  categories: { id: string; name: string }[]
  sportType: string | null
  /** «alumno», «jugador»… */
  person: string
  defaultTechnicalMeta?: TechnicalMeta
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const isEditing = !!athleteId
  const sportConfig = getSportConfig(sportType)
  // En jiu-jitsu el cinturón se pide al crear la ficha; después se gradúa o se corrige desde ella.
  const sportFields = (sportConfig?.fields ?? []).filter((field) => !(isEditing && isBjj(sportType) && isRankField(field)))
  const showMartialArtsTournaments = isMartialArtsAcademySport(sportType ?? undefined)
  const [technicalMeta, setTechnicalMeta] = useState<TechnicalMeta>(() => {
    const m = { ...(defaultTechnicalMeta ?? {}) }
    if (showMartialArtsTournaments) delete m.tournament_history
    return m
  })
  // Sin tocarlos no se mandan: mientras esta pantalla está abierta, el alumno puede anotar otro desde su portal.
  const [changedTournaments, setChangedTournaments] = useState<TournamentHistoryEntry[] | null>(null)

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      document_number: '',
      birth_date: '',
      emergency_contact: '',
      emergency_phone: '',
      notes: '',
      health_status: 'healthy',
      status: 'active',
      jersey_number: null,
      category: 'General',
      category_id: null,
      ...defaultValues,
    },
  })
  const { errors } = form.formState

  async function onSubmit(values: FormValues) {
    setLoading(true)
    try {
      const cleanMeta: TechnicalMeta = {}
      for (const [k, v] of Object.entries(technicalMeta)) {
        if (k === 'tournament_history') continue
        if (v !== null && v !== undefined && v !== '') cleanMeta[k] = v
      }

      if (showMartialArtsTournaments) {
        if (changedTournaments) cleanMeta.tournament_history = cleanTournamentHistoryEntries(changedTournaments) ?? []
        delete cleanMeta.competition_record
        delete cleanMeta.fights
      }

      const input: AthleteInput = {
        ...values,
        jersey_number: sportConfig?.hideJerseyNumber ? null : (values.jersey_number ?? null),
        category: values.category || 'General',
        category_id: values.category_id ?? null,
        technical_meta: cleanMeta,
        performance_meta: {},
      }

      if (isEditing) {
        await updateAthlete(athleteId, input)
        toast.success('Datos guardados')
        router.push(`/dashboard/athletes/${athleteId}`)
      } else {
        const athlete = await createAthlete(input)
        toast.success('Ficha creada')
        router.push(`/dashboard/athletes/${athlete.id}`)
      }
    } catch (err) {
      toast.error(errorText(err, values.jersey_number
        ? 'No se pudo guardar. Revisa que el número de camiseta no esté repetido en su categoría.'
        : 'No se pudo guardar. Revisa los datos e inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} autoComplete="off" className="flex max-w-3xl flex-col gap-6">
      <Section title="Datos personales">
        <Field id="name" label="Nombre completo" required error={errors.name?.message} className="sm:col-span-2">
          <Input id="name" aria-invalid={!!errors.name} {...form.register('name')} />
        </Field>
        <Field id="email" label="Correo" error={errors.email?.message}>
          <Input id="email" type="email" aria-invalid={!!errors.email} {...form.register('email')} />
        </Field>
        <Field id="phone" label="Teléfono">
          <Input id="phone" type="tel" placeholder="+56 9 1234 5678" {...form.register('phone')} />
        </Field>
        <Field id="document_number" label="RUT o documento">
          <Input id="document_number" placeholder="12.345.678-9" {...form.register('document_number')} />
        </Field>
        <Field id="birth_date" label="Fecha de nacimiento">
          <Input id="birth_date" type="date" {...form.register('birth_date')} />
        </Field>
      </Section>

      <Section title="Contacto de emergencia">
        <Field id="emergency_contact" label="Nombre del contacto">
          <Input id="emergency_contact" {...form.register('emergency_contact')} />
        </Field>
        <Field id="emergency_phone" label="Teléfono del contacto">
          <Input id="emergency_phone" type="tel" placeholder="+56 9 8765 4321" {...form.register('emergency_phone')} />
        </Field>
      </Section>

      <Section title="Ficha deportiva">
        {categories.length > 0 && (
          <Field id="category" label="Categoría">
            <select
              id="category"
              value={form.watch('category_id') ?? ''}
              onChange={(e) => {
                const selected = categories.find((c) => c.id === e.target.value)
                form.setValue('category_id', selected?.id ?? null)
                form.setValue('category', selected?.name ?? 'General')
              }}
              className="field w-full"
            >
              <option value="">Sin categoría</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        {!sportConfig?.hideJerseyNumber && (
          <Field
            id="jersey_number"
            label="Número de camiseta"
            help="No se puede repetir dentro de una categoría."
            error={errors.jersey_number && 'Usa un número del 1 al 999'}
          >
            <Input
              id="jersey_number"
              type="number"
              min="1"
              max="999"
              value={form.watch('jersey_number') ?? ''}
              onChange={(e) => form.setValue('jersey_number', e.target.value ? Number(e.target.value) : null)}
            />
          </Field>
        )}
        {sportFields.map((field) => (
          <div key={field.key} className={field.type === 'multiselect' ? 'sm:col-span-2' : undefined}>
            <SportFieldInput
              field={field}
              value={technicalMeta[field.key]}
              // Sin nada marcado el dato se borra, en vez de guardar una lista vacía.
              onChange={(value) => setTechnicalMeta((prev) => ({ ...prev, [field.key]: Array.isArray(value) && value.length === 0 ? null : value }))}
            />
          </div>
        ))}
      </Section>

      <Section title="Estado y notas">
        <Field id="status" label="Estado">
          <select id="status" className="field w-full" {...form.register('status')}>
            <option value="active">Activo</option>
            <option value="inactive">Inactivo</option>
            <option value="suspended">Suspendido</option>
          </select>
        </Field>
        <Field id="health_status" label="Salud">
          <select id="health_status" className="field w-full" {...form.register('health_status')}>
            <option value="healthy">Apto</option>
            <option value="observation">En observación</option>
            <option value="injured">Lesionado</option>
          </select>
        </Field>
        <Field id="notes" label="Notas internas" className="sm:col-span-2">
          <textarea id="notes" rows={3} placeholder="Solo las ve tu equipo" className="field field-area w-full resize-none" {...form.register('notes')} />
        </Field>
      </Section>

      {showMartialArtsTournaments && sportType && (
        <Panel title={isBjj(sportType) ? 'Campeonatos' : 'Torneos y logros'}>
          <MartialArtsTournamentHistory
            sportType={sportType}
            entries={changedTournaments ?? parseTournamentHistory(defaultTechnicalMeta ?? {})}
            defaults={competitorDefaults(technicalMeta, defaultValues?.birth_date, new Date().toISOString())}
            onChange={setChangedTournaments}
          />
        </Panel>
      )}

      {/* El formulario es largo: en celular los botones quedan siempre a mano. */}
      <div className="flex gap-2 max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:border-t max-md:bg-background max-md:px-4 max-md:py-3 max-md:[&>*]:flex-1 md:justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : isEditing ? 'Guardar cambios' : `Crear ${person}`}</Button>
      </div>
    </form>
  )
}

function Section({ title, children }: ComponentProps<typeof Panel>) {
  return (
    <Panel title={title}>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Panel>
  )
}

function Field({ id, label, required, help, error, className, children }: {
  id: string
  label: string
  required?: boolean
  help?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span aria-hidden className="-ml-1 text-danger">*</span>}
      </Label>
      {children}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}
