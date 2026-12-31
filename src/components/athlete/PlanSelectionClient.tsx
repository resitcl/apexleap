'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PlanDetails, type PlanOption } from '@/components/athlete/PlanDetails'
import { Button } from '@/components/ui/button'
import { enrollInPlan } from '@/lib/actions/athlete-enrollment'
import { errorText } from '@/lib/error-text'

export function PlanSelectionClient({ plans }: { plans: PlanOption[] }) {
  const router = useRouter()
  const [loading, setLoading] = useState<string | null>(null)

  async function handleSelect(planId: string) {
    setLoading(planId)
    try {
      const result = await enrollInPlan(planId)
      if (result.error) {
        toast.error(result.error)
        setLoading(null)
        return
      }
      toast.success('Inscripción lista. Te damos la bienvenida.')
      router.push('/dashboard/athlete')
      router.refresh()
      // No se reactivan los botones tras el éxito: mientras navega, un segundo toque cancelaba
      // la suscripción recién creada y generaba otra.
    } catch (err) {
      toast.error(errorText(err, 'No pudimos inscribirte. Vuelve a intentarlo.'))
      setLoading(null)
    }
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((plan) => (
        <li key={plan.id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:p-5">
          <PlanDetails plan={plan} />
          <Button type="button" onClick={() => handleSelect(plan.id)} disabled={!!loading} className="w-full">
            {loading === plan.id ? 'Inscribiendo…' : 'Elegir este plan'}
            <span className="sr-only">: {plan.name}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}
