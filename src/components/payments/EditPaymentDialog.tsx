'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { updatePayment } from '@/lib/actions/payments'
import { errorText } from '@/lib/error-text'
import { PAYMENT_METHOD_LABELS } from '@/lib/payment-methods'
import { isGatewayPayment, UNPAID_STATUSES } from '@/lib/payment-status'

export type EditablePayment = {
  id: string
  concept: string
  amount: number
  due_date: string
  status: string
  paid_at: string | null
  notes: string | null
  payment_method: string | null
  plan_id: string | null
  period_start: string | null
  period_end: string | null
}

export function EditPaymentDialog({ payment, open, onClose }: { payment: EditablePayment; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <EditForm payment={payment} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

const day = (value: string | null) => value?.slice(0, 10) ?? ''

function EditForm({ payment, onClose }: { payment: EditablePayment; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    concept: payment.concept,
    amount: String(payment.amount),
    due_date: day(payment.due_date),
    paid_at: day(payment.paid_at),
    period_start: day(payment.period_start),
    period_end: day(payment.period_end),
    payment_method: payment.payment_method ?? '',
    notes: payment.notes ?? '',
  })
  const paid = payment.status === 'paid'
  // Lo que cobró una pasarela no se corrige aquí: el monto y las fechas los fija ella.
  const locked = isGatewayPayment(form)
  // En una cuota por cobrar, el medio diría que la persona ya avisó que pagó.
  const withMethod = !UNPAID_STATUSES.includes(payment.status) || isGatewayPayment(payment)
  const hasPeriod = !!(payment.plan_id || payment.period_start || payment.period_end)

  const field = (name: keyof typeof form) => ({
    id: `${payment.id}-${name}`,
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [name]: e.target.value })),
  })

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await updatePayment(payment.id, {
        concept: form.concept.trim(),
        notes: form.notes || null,
        ...(withMethod && { payment_method: form.payment_method || null }),
        ...(!locked && {
          amount: Number(form.amount),
          due_date: form.due_date,
          period_start: form.period_start || null,
          period_end: form.period_end || null,
          ...(paid && { paid_at: form.paid_at }),
        }),
      })
      toast.success('Pago actualizado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar el pago. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Editar pago</DialogTitle>
        <DialogDescription>
          {locked
            ? 'Es un pago en línea: solo puedes cambiar el concepto, el medio de pago y las notas.'
            : 'Los cambios se ven de inmediato en tus cifras.'}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor={`${payment.id}-concept`}>Concepto</Label>
        <input {...field('concept')} required minLength={2} className="field w-full" />
      </div>
      {!locked && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={`${payment.id}-amount`}>Monto</Label>
              <input {...field('amount')} type="number" inputMode="numeric" min="0" step="1" required className="field w-full" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${payment.id}-due_date`}>Vence</Label>
              <input {...field('due_date')} type="date" required className="field w-full" />
            </div>
          </div>
          {paid && (
            <div className="grid gap-1.5">
              <Label htmlFor={`${payment.id}-paid_at`}>Fecha de pago</Label>
              <input {...field('paid_at')} type="date" required className="field w-full" />
            </div>
          )}
          {hasPeriod && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor={`${payment.id}-period_start`}>Cubre desde</Label>
                <input {...field('period_start')} type="date" className="field w-full" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${payment.id}-period_end`}>Hasta</Label>
                <input {...field('period_end')} type="date" className="field w-full" />
              </div>
            </div>
          )}
        </>
      )}
      {withMethod && (
        <div className="grid gap-1.5">
          <Label htmlFor={`${payment.id}-payment_method`}>Medio de pago</Label>
          <select {...field('payment_method')} className="field w-full">
            <option value="">Sin especificar</option>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor={`${payment.id}-notes`}>Notas</Label>
        <textarea {...field('notes')} rows={2} className="field field-area w-full resize-none" />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}
