'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PersonalFields, type PersonalData } from '@/components/athlete/PersonalFields'
import { SportFieldInput } from '@/components/athlete/SportFieldInput'
import { WelcomeScreen } from '@/components/athlete/WelcomeScreen'
import { Button } from '@/components/ui/button'
import { DataList, Panel } from '@/components/ui/page-kit'
import { saveAthleteProfileSelf } from '@/lib/actions/athlete-enrollment'
import type { OnboardingData } from '@/lib/athlete-enrollment-shared'
import { isBjj, isRankField, readRank } from '@/lib/belt-progression'
import { errorText } from '@/lib/error-text'
import { formatDay } from '@/lib/format'
import type { SportConfig, SportField } from '@/lib/sport-fields'

interface Props {
  data: OnboardingData
  sportConfig: SportConfig | null
  onComplete: () => void
}

type Step = 'personal' | 'sport' | 'review'

/** El valor con el nombre que se ve en el formulario, no con su clave. */
function displayValue(field: SportField, value: unknown): string {
  const label = (v: unknown) => field.options?.find((o) => o.value === v)?.label ?? String(v)
  return Array.isArray(value) ? value.map(label).join(', ') : label(value)
}

export function AthleteProfileOnboarding({ data, sportConfig, onComplete }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [loading, setLoading] = useState(false)
  const busy = loading || isPending

  const [person, setPerson] = useState<PersonalData>({
    name: data.athlete?.name ?? data.user.fullName ?? '',
    phone: data.athlete?.phone ?? '',
    birthDate: data.athlete?.birth_date ?? '',
    emergencyContact: data.athlete?.emergency_contact ?? '',
    emergencyPhone: data.athlete?.emergency_phone ?? '',
  })
  const [techMeta, setTechMeta] = useState<Record<string, unknown>>(data.athlete?.technical_meta ?? {})

  const isPersonalComplete = person.name.trim() && person.phone.trim() && person.birthDate
  // Si su academia ya registró el cinturón, no se le pregunta de nuevo.
  const hasRank = isBjj(data.club.sport_type) && !!readRank(data.athlete?.technical_meta)
  const sportFields = (sportConfig?.fields ?? []).filter((field) => !(hasRank && isRankField(field)))

  const steps: Step[] = sportFields.length > 0 ? ['personal', 'sport', 'review'] : ['personal', 'review']
  const [stepIndex, setStepIndex] = useState(0)
  const progress = { current: stepIndex + 1, total: steps.length }
  const back = () => setStepIndex((i) => i - 1)
  const next = () => setStepIndex((i) => i + 1)

  async function handleSave() {
    if (!person.name.trim()) {
      toast.error('El nombre es obligatorio')
      return
    }

    setLoading(true)
    try {
      await saveAthleteProfileSelf({
        name: person.name,
        phone: person.phone || undefined,
        birth_date: person.birthDate || undefined,
        emergency_contact: person.emergencyContact || undefined,
        emergency_phone: person.emergencyPhone || undefined,
        technical_meta: techMeta,
      })
      toast.success('Perfil guardado')
      startTransition(() => {
        router.refresh()
        onComplete()
      })
    } catch (err) {
      toast.error(errorText(err, 'No pudimos guardar tu perfil. Vuelve a intentarlo.'))
    } finally {
      setLoading(false)
    }
  }

  if (steps[stepIndex] === 'personal') {
    const firstName = data.user.fullName?.split(' ')[0]
    return (
      <WelcomeScreen
        club={data.club}
        step={progress}
        title={firstName ? `Hola, ${firstName}` : 'Completa tu perfil'}
        description={`Completa tu perfil para comenzar en ${data.club.name}.`}
      >
        <PersonalFields
          data={person}
          onChange={(patch) => setPerson((prev) => ({ ...prev, ...patch }))}
          required={['name', 'phone', 'birthDate']}
        />
        <Button size="lg" onClick={next} disabled={!isPersonalComplete}>Continuar</Button>
      </WelcomeScreen>
    )
  }

  if (steps[stepIndex] === 'sport' && sportConfig) {
    return (
      <WelcomeScreen
        club={data.club}
        step={progress}
        title="Ficha deportiva"
        description="Esta información nos ayuda a personalizar tu experiencia."
      >
        <div className="space-y-4">
          {sportFields.map((field) => (
            <SportFieldInput
              key={field.key}
              field={field}
              value={techMeta[field.key] ?? null}
              onChange={(value) => setTechMeta((prev) => ({ ...prev, [field.key]: value }))}
            />
          ))}
        </div>
        <div className="flex gap-3">
          <Button size="lg" variant="outline" onClick={back}>Atrás</Button>
          <Button size="lg" onClick={next} className="flex-1">Continuar</Button>
        </div>
      </WelcomeScreen>
    )
  }

  return (
    <WelcomeScreen
      club={data.club}
      step={progress}
      title="Revisa tu información"
      description="Después podrás cambiarla cuando quieras en Perfil."
    >
      <Panel title="Resumen de tu perfil">
        <DataList
          items={[
            { label: 'Nombre', value: person.name },
            { label: 'Teléfono', value: person.phone || '—' },
            {
              label: 'Fecha de nacimiento',
              value: person.birthDate ? formatDay(person.birthDate, { day: 'numeric', month: 'long', year: 'numeric' }) : '—',
            },
            !!person.emergencyContact && { label: 'Contacto de emergencia', value: person.emergencyContact },
            ...sportFields.map((field) => {
              const value = techMeta[field.key]
              return !!value && { label: field.label, value: displayValue(field, value) }
            }),
          ]}
        />
      </Panel>
      <div className="flex gap-3">
        <Button size="lg" variant="outline" onClick={back} disabled={busy}>Editar</Button>
        <Button size="lg" onClick={handleSave} disabled={busy} className="flex-1">
          {busy ? 'Guardando…' : 'Confirmar y continuar'}
        </Button>
      </div>
    </WelcomeScreen>
  )
}
