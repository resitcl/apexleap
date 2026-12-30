'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Panel } from '@/components/ui/page-kit'
import { createPayment } from '@/lib/actions/payments'
import { todayYmd } from '@/lib/billing-utils'
import { formatPlanPrice } from '@/lib/format'
import { paymentMethodLabel } from '@/lib/payment-methods'

const METHODS = ['cash', 'transfer', 'webpay', 'flow', 'mercadopago']

const STATUSES: Record<string, string> = { paid: 'Pagado', pending: 'Pendiente', overdue: 'Vencido' }

type Plan = { id: string; name: string; price: number; billing_cycle: string; forSale: boolean }

const planOption = (p: Plan) => <option key={p.id} value={p.id}>{p.name}, {formatPlanPrice(p.price, p.billing_cycle)}</option>

interface Props {
  athletes: { id: string; name: string }[]
  plans: Plan[]
  defaultAthleteId?: string
  /** «Alumno», «Jugador»: como le dice el club. */
  athleteLabel: string
}

export function NewPaymentForm({ athletes, plans, defaultAthleteId, athleteLabel }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    athlete_id: defaultAthleteId ?? '',
    plan_id: '',
    concept: '',
    amount: '',
    status: 'paid',
    due_date: todayYmd(),
    paid_at: todayYmd(),
    payment_method: '',
    notes: '',
  })
  const person = athleteLabel.toLowerCase()
  const paid = form.status === 'paid'
  // Quien está en un plan que ya no se vende lo sigue pagando.
  const retired = plans.filter((p) => !p.forSale)

  function handleChange(key: string, value: string) {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      // Al elegir un plan se llenan el monto y el concepto.
      if (key === 'plan_id' && value) {
        const plan = plans.find((p) => p.id === value)
        if (plan) {
          next.amount = String(plan.price)
          next.concept = `Mensualidad - ${plan.name}`
        }
      }
      return next
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.athlete_id) { toast.error(`Elige un ${person}`); return }
    if (!form.concept) { toast.error('Escribe el concepto del pago'); return }
    if (!form.amount || Number(form.amount) <= 0) { toast.error('Escribe un monto mayor que cero'); return }
    if (!form.due_date) { toast.error('Falta la fecha de vencimiento'); return }

    setLoading(true)
    try {
      const result = await createPayment({
        athlete_id: form.athlete_id,
        plan_id: form.plan_id || null,
        concept: form.concept,
        amount: Number(form.amount),
        status: form.status as 'pending' | 'paid' | 'overdue' | 'failed' | 'cancelled',
        due_date: form.due_date,
        payment_method: (paid && form.payment_method) || null,
        notes: form.notes || null,
        // Solo la fecha: el servidor la ancla al mediodía (medianoche UTC era el día anterior en Chile).
        paid_at: paid ? form.paid_at : null,
        transaction_id: null,
      })
      if (!result.ok) {
        // Motivo concreto (p. ej. cuota del período ya pagada). Se queda en el formulario.
        toast.error(result.error)
        return
      }
      // message: cuando se pagó una cuota que ya existía en vez de crear una nueva.
      toast.success(result.message ?? (paid ? 'Pago registrado' : 'Cobro registrado'))
      router.push('/dashboard/payments')
    } catch {
      toast.error('No se pudo registrar el pago. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-xl flex-col gap-6">
      <Panel title="Qué se cobra">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="athlete_id">{athleteLabel}</Label>
            <select id="athlete_id" value={form.athlete_id} onChange={(e) => handleChange('athlete_id', e.target.value)} className="field w-full">
              <option value="">Elige un {person}</option>
              {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="plan_id">Plan (opcional)</Label>
            <select id="plan_id" value={form.plan_id} onChange={(e) => handleChange('plan_id', e.target.value)} className="field w-full">
              <option value="">Sin plan</option>
              {plans.filter((p) => p.forSale).map(planOption)}
              {retired.length > 0 && <optgroup label="Ya no se venden">{retired.map(planOption)}</optgroup>}
            </select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="concept">Concepto</Label>
            <Input id="concept" value={form.concept} onChange={(e) => handleChange('concept', e.target.value)} placeholder="Ej.: Mensualidad de marzo" />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="amount">Monto</Label>
            <div className="relative">
              <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">$</span>
              <Input
                id="amount"
                type="number"
                inputMode="numeric"
                className="pl-7"
                value={form.amount}
                onChange={(e) => handleChange('amount', e.target.value)}
                min="0"
                step="1"
              />
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Estado del pago">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="status">Estado</Label>
            <select id="status" value={form.status} onChange={(e) => handleChange('status', e.target.value)} className="field w-full">
              {Object.entries(STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="due_date">{paid ? 'Vencía el' : 'Vence el'}</Label>
            <Input id="due_date" type="date" value={form.due_date} onChange={(e) => handleChange('due_date', e.target.value)} />
          </div>
          {paid && (
            <>
              <div className="grid content-start gap-1.5">
                <Label htmlFor="paid_at">Se pagó el</Label>
                <Input id="paid_at" type="date" value={form.paid_at} onChange={(e) => handleChange('paid_at', e.target.value)} />
              </div>
              <div className="grid content-start gap-1.5">
                <Label htmlFor="payment_method">Medio de pago</Label>
                <select id="payment_method" value={form.payment_method} onChange={(e) => handleChange('payment_method', e.target.value)} className="field w-full">
                  <option value="">Sin especificar</option>
                  {METHODS.map((m) => <option key={m} value={m}>{paymentMethodLabel(m)}</option>)}
                </select>
              </div>
              {form.plan_id && (
                <p className="text-muted-foreground sm:col-span-2">Al guardarlo se activa su suscripción a este plan.</p>
              )}
            </>
          )}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="notes">Notas (opcional)</Label>
            <textarea id="notes" value={form.notes} onChange={(e) => handleChange('notes', e.target.value)} rows={2} className="field field-area w-full resize-none" />
          </div>
        </div>
      </Panel>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : `Registrar como ${STATUSES[form.status].toLowerCase()}`}</Button>
      </div>
    </form>
  )
}
