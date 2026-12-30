'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { WelcomeScreen } from '@/components/athlete/WelcomeScreen'
import { Button } from '@/components/ui/button'
import { RowList } from '@/components/ui/page-kit'
import { markTourCompleted } from '@/lib/actions/athlete-enrollment'
import type { OnboardingData } from '@/lib/athlete-enrollment-shared'
import { isBjj } from '@/lib/belt-progression'
import { isMartialArtsAcademySport } from '@/lib/sport-fields'

interface Props {
  data: OnboardingData
  isTeamSport: boolean
}

type Stop = { title: string; description: string; features: string[] }

/** Un paso por pantalla, con el nombre y el orden que tiene en el menú (`buildPortalMenu`). */
function tourStops(isTeamSport: boolean, sport: string | null): Stop[] {
  const stops: (Stop | false)[] = [
    {
      title: 'Inicio',
      description: 'Lo que necesitas saber apenas entras.',
      features: ['Tu plan y lo que tengas por pagar', 'Tu próxima clase y los eventos que vienen', 'Un aviso si tienes un documento vencido'],
    },
    {
      title: 'Horarios',
      description: 'En la sección Clases.',
      features: ['Las clases de los próximos 7 días, con su hora y sede', 'Los eventos y competencias que vienen'],
    },
    {
      title: 'Asistencia',
      description: 'También en Clases. Marcas tu llegada con el código QR de la sede.',
      features: [
        'Escanea el código con la cámara de tu celular',
        'Permite la ubicación, para confirmar que estás ahí',
        'Revisa cuántas veces has ido este mes y las anteriores',
      ],
    },
    isBjj(sport) && {
      title: 'Progreso',
      description: 'También en Clases. Tu camino al próximo grado y al próximo cinturón.',
      features: ['Las clases que llevas y las que te faltan', 'Cuánto te tomaría a tu ritmo', 'Cuándo recibiste cada grado'],
    },
    isBjj(sport) && {
      title: 'Campeonatos',
      description: 'Los que vienen y los que ya hiciste.',
      features: ['Los próximos publicados en Smoothcomp, con su fecha y ciudad', 'Marca «Voy» para que tu profesor lo sepa', 'Tus resultados y tus medallas'],
    },
    isTeamSport && {
      title: 'Partidos',
      description: 'Los partidos a los que te han citado.',
      features: ['Los que vienen, con su fecha y lugar', 'Los que ya jugaste, con su resultado', 'Cuántos has ganado, empatado y perdido'],
    },
    isTeamSport && {
      title: 'Citaciones',
      description: 'En la sección Partidos.',
      features: ['Cuándo te citaron y contra quién', 'Si vas de titular o suplente', 'Tu número y tu posición'],
    },
    isTeamSport && {
      title: 'Estadísticas',
      description: 'También en Partidos. Lo que el club anota de ti en cada uno.',
      features: ['Tus totales y tu promedio por partido', 'El detalle partido a partido'],
    },
    {
      title: 'Pagos',
      description: 'Tus cuotas y tu plan.',
      features: ['Lo que tienes pendiente o vencido', 'Paga o avisa que ya transferiste', 'El historial de tus pagos', 'Tu plan y cuándo vence, en la pestaña Mi plan'],
    },
    {
      title: 'Documentos',
      description: 'En la sección Perfil. Tu ficha médica, tus contratos y tus demás papeles.',
      features: ['Si cada uno está aprobado, en revisión o rechazado', 'Cuándo vence'],
    },
    isMartialArtsAcademySport(sport) && !isBjj(sport) && {
      title: 'Torneos y logros',
      description: 'También en Perfil. Tu historial de competencias.',
      features: ['Tus torneos, con su federación, fecha y resultados', 'Cuántas medallas llevas'],
    },
  ]
  return stops.filter((stop): stop is Stop => stop !== false)
}

/** Recorrido por el portal la primera vez que se entra. Se puede omitir en cualquier paso. */
export function PlatformTourWizard({ data, isTeamSport }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [index, setIndex] = useState(0)

  const stops = tourStops(isTeamSport, data.club.sport_type)
  const stop = stops[index]
  const isLast = index === stops.length - 1

  function finish() {
    startTransition(async () => {
      // Si no se alcanza a guardar, el recorrido vuelve a salir la próxima vez: no vale la pena un error.
      await markTourCompleted().catch(() => {})
      startTransition(() => router.refresh())
    })
  }

  return (
    <WelcomeScreen
      club={data.club}
      step={{ current: index + 1, total: stops.length }}
      title={stop.title}
      description={stop.description}
    >
      <RowList>
        {stop.features.map((feature) => (
          <li key={feature} className="border-row px-4 py-3 not-first:border-t md:px-5">{feature}</li>
        ))}
      </RowList>

      <div className="flex flex-col gap-3">
        <div className="flex gap-3">
          {index > 0 && (
            <Button variant="outline" onClick={() => setIndex(index - 1)} disabled={isPending} className="flex-1">Anterior</Button>
          )}
          <Button onClick={isLast ? finish : () => setIndex(index + 1)} disabled={isPending} className="flex-1">
            {!isLast ? 'Siguiente' : isPending ? 'Entrando…' : 'Entrar al portal'}
          </Button>
        </div>
        {!isLast && (
          <Button variant="ghost" onClick={finish} disabled={isPending}>{isPending ? 'Entrando…' : 'Omitir recorrido'}</Button>
        )}
      </div>
    </WelcomeScreen>
  )
}
