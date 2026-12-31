'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PersonalFields, type PersonalData } from '@/components/athlete/PersonalFields'
import { SportFieldInput } from '@/components/athlete/SportFieldInput'
import { WelcomeNotes, WelcomeScreen } from '@/components/athlete/WelcomeScreen'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Panel } from '@/components/ui/page-kit'
import { Textarea } from '@/components/ui/textarea'
import { requestEnrollment } from '@/lib/actions/athlete-enrollment'
import type { OnboardingData } from '@/lib/athlete-enrollment-shared'
import { errorText } from '@/lib/error-text'
import type { SportConfig } from '@/lib/sport-fields'

interface Props {
  data: OnboardingData
  sportConfig: SportConfig | null
}

export function EnrollmentRequestWizard({ data, sportConfig }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [loading, setLoading] = useState(false)
  const busy = loading || isPending

  const [person, setPerson] = useState<PersonalData>({
    name: data.user.fullName ?? '',
    phone: '',
    birthDate: '',
    emergencyContact: '',
    emergencyPhone: '',
  })
  const [techMeta, setTechMeta] = useState<Record<string, unknown>>({})
  const [notes, setNotes] = useState('')

  const isFormValid = person.name.trim() && person.phone.trim() && person.birthDate

  async function handleSubmit() {
    if (!isFormValid) {
      toast.error('Completa los campos obligatorios')
      return
    }

    setLoading(true)
    try {
      const result = await requestEnrollment({
        name: person.name,
        phone: person.phone || undefined,
        birth_date: person.birthDate || undefined,
        emergency_contact: person.emergencyContact || undefined,
        emergency_phone: person.emergencyPhone || undefined,
        technical_meta: techMeta,
        notes: notes || undefined,
      })
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success('Solicitud enviada')
      startTransition(() => {
        router.refresh()
      })
    } catch (err) {
      toast.error(errorText(err, 'No pudimos enviar tu solicitud. Vuelve a intentarlo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <WelcomeScreen
      club={data.club}
      title="Solicitud de inscripción"
      description={`Completa tus datos para solicitar unirte a ${data.club.name}. Tu solicitud será revisada por el equipo técnico.`}
    >
      <PersonalFields
        data={person}
        onChange={(patch) => setPerson((prev) => ({ ...prev, ...patch }))}
        required={['name', 'phone', 'birthDate']}
      />

      {sportConfig && sportConfig.fields.length > 0 && (
        <Panel title="Ficha deportiva">
          <div className="space-y-4">
            {sportConfig.fields.map((field) => (
              <SportFieldInput
                key={field.key}
                field={field}
                value={techMeta[field.key] ?? null}
                onChange={(value) => setTechMeta((prev) => ({ ...prev, [field.key]: value }))}
              />
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Información adicional">
        <Label htmlFor="notes" className="mb-1.5">¿Algo que debamos saber? (opcional)</Label>
        <Textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej.: experiencia previa, lesiones a considerar, disponibilidad horaria…"
          rows={3}
        />
      </Panel>

      <WelcomeNotes
        items={[{
          title: '¿Qué sigue?',
          text: 'Una vez enviada tu solicitud, el equipo técnico la revisará. Recibirás un correo electrónico cuando tu solicitud sea aprobada para completar el proceso de inscripción.',
        }]}
      />

      <Button size="lg" onClick={handleSubmit} disabled={busy || !isFormValid}>
        {busy ? 'Enviando…' : 'Enviar solicitud'}
      </Button>
    </WelcomeScreen>
  )
}

export function PendingApprovalScreen({ data }: { data: OnboardingData }) {
  return (
    <WelcomeScreen
      club={data.club}
      title="Solicitud en revisión"
      description={`El equipo de ${data.club.name} está revisando tu solicitud de inscripción.`}
    >
      <WelcomeNotes
        items={[
          {
            title: 'Esperando aprobación',
            text: 'El equipo técnico revisará tu perfil y experiencia. Te avisaremos por correo electrónico cuando haya una respuesta.',
          },
          {
            title: 'Próximo paso',
            text: 'Una vez aprobada tu solicitud, podrás elegir un plan y completar el pago para activar tu membresía.',
          },
        ]}
      />
      <p className="text-muted-foreground">Puedes cerrar esta página. Te enviaremos un correo cuando tu solicitud sea procesada.</p>
    </WelcomeScreen>
  )
}

export function RejectedScreen({ data }: { data: OnboardingData }) {
  return (
    <WelcomeScreen
      club={data.club}
      title="Solicitud no aprobada"
      description={`Lamentablemente, tu solicitud de inscripción en ${data.club.name} no fue aprobada en esta oportunidad.`}
    >
      <p>Si tienes preguntas sobre esta decisión, escribe a la administración.</p>
      <p className="text-muted-foreground">Gracias por tu interés en {data.club.name}.</p>
    </WelcomeScreen>
  )
}
