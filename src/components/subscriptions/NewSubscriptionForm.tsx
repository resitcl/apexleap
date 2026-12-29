'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Panel } from '@/components/ui/page-kit'
import { createSubscription } from '@/lib/actions/subscriptions'
import { todayYmd } from '@/lib/billing-utils'
import { formatPlanPrice } from '@/lib/format'
import { paymentMethodLabel } from '@/lib/payment-methods'

const METHODS = ['cash', 'transfer', 'webpay', 'flow', 'mercadopago']

interface Props {
  athletes: { id: string; name: string }[]
  plans: { id: string; name: string; price: number; billing_cycle: string }[]
  defaultAthleteId?: string
  /** «Alumno», «Jugador»: como le dice el club. */
  athleteLabel: string
}

export function NewSubscriptionForm({ athletes, plans, defaultAthleteId, athleteLabel }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    athlete_id: defaultAthleteId ?? '',
    plan_id: '',
    status: 'active',
    start_date: todayYmd(),
    end_date: '',
    payment_method: '',
    notes: '',
  })
  const person = athleteLabel.toLowerCase()

  function set(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.athlete_id) { toast.error(`Elige un ${person}`); return }
    if (!form.plan_id)    { toast.error('Elige un plan'); return }

    setLoading(true)
    try {
      await createSubscription({
        athlete_id: form.athlete_id,
        plan_id: form.plan_id,
        status: form.status as 'active' | 'paused' | 'cancelled' | 'expired',
        start_date: form.start_date,
        end_date: form.end_date || null,
        payment_method: form.payment_method || null,
        auto_renew: true,
        notes: form.notes || null,
      })
      toast.success('Plan asignado')
      router.push('/dashboard/subscriptions')
    } catch {
      toast.error('No se pudo asignar el plan. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-xl flex-col gap-6">
      <Panel title={`${athleteLabel} y plan`}>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="athlete_id">{athleteLabel}</Label>
            <select id="athlete_id" value={form.athlete_id} onChange={(e) => set('athlete_id', e.target.value)} className="field w-full">
              <option value="">Elige un {person}</option>
              {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="plan_id">Plan</Label>
            <select id="plan_id" value={form.plan_id} onChange={(e) => set('plan_id', e.target.value)} className="field w-full">
              <option value="">Elige un plan</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name}, {formatPlanPrice(p.price, p.billing_cycle)}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">Si ya tiene un plan activo, este lo reemplaza.</p>
          </div>
        </div>
      </Panel>

      <Panel title="Vigencia y cobro">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="start_date">Empieza el</Label>
            <Input id="start_date" type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="end_date">Termina el (opcional)</Label>
            <Input id="end_date" type="date" value={form.end_date} onChange={(e) => set('end_date', e.target.value)} />
            <p className="text-xs text-muted-foreground">Si lo dejas vacío, se calcula según el ciclo del plan.</p>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="status">Estado</Label>
            <select id="status" value={form.status} onChange={(e) => set('status', e.target.value)} className="field w-full">
              <option value="active">Activa</option>
              <option value="paused">Pausada</option>
            </select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="payment_method">Medio de pago (opcional)</Label>
            <select id="payment_method" value={form.payment_method} onChange={(e) => set('payment_method', e.target.value)} className="field w-full">
              <option value="">Sin especificar</option>
              {METHODS.map((m) => <option key={m} value={m}>{paymentMethodLabel(m)}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="notes">Notas (opcional)</Label>
            <textarea id="notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} className="field field-area w-full resize-none" />
          </div>
        </div>
      </Panel>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Asignar plan'}</Button>
      </div>
    </form>
  )
}
