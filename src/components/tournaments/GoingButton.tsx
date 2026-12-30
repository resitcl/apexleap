'use client'

import { useOptimistic, useTransition } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { setClubGoing, setGoing } from '@/lib/actions/tournaments'
import { cn } from '@/lib/utils'

const FAILED = 'No se pudo guardar. Inténtalo de nuevo.'

/** Botón que queda marcado: «Voy», del alumno, o «Vamos», de la academia. */
export function GoingButton({ tournamentId, name, by, active }: {
  tournamentId: number
  name: string
  by: 'me' | 'club'
  active: boolean
}) {
  const [saving, startTransition] = useTransition()
  const [isOn, setIsOn] = useOptimistic(active)
  const label = by === 'me' ? 'Voy' : 'Vamos'

  function toggle() {
    startTransition(async () => {
      setIsOn(!isOn)
      const { error } = await (by === 'me' ? setGoing : setClubGoing)(tournamentId, !isOn).catch(() => ({ error: FAILED }))
      if (error) toast.error(error)
    })
  }

  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={isOn}
      aria-label={`${label} a ${name}`}
      disabled={saving}
      onClick={toggle}
      className={cn('min-w-22 disabled:opacity-100 max-md:h-11', isOn && 'border-primary bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary')}
    >
      {isOn && <Check />}
      {label}
    </Button>
  )
}
