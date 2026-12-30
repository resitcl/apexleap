'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { markAsPaid } from '@/lib/actions/payments'
import { todayYmd } from '@/lib/billing-utils'
import { errorText } from '@/lib/error-text'
import { formatDay, formatMoney } from '@/lib/format'

// Solo lo que se confirma a mano. Las pasarelas (Flow, MercadoPago…) avisan solas.
const METHODS = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'transfer', label: 'Transferencia' },
  { value: 'other', label: 'Otro' },
]

type Payment = { id: string; concept: string; amount: number; due_date: string }

/** Registra que se recibió una cuota que ya estaba emitida. */
export function RegisterPaymentDialog({ payment, person, open, onClose }: {
  payment: Payment
  person: string
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <RegisterForm payment={payment} person={person} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function RegisterForm({ payment, person, onClose }: { payment: Payment; person: string; onClose: () => void }) {
  const [method, setMethod] = useState('cash')
  const [paidAt, setPaidAt] = useState(() => todayYmd())
  const [saving, setSaving] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await markAsPaid(payment.id, method, paidAt)
      toast.success('Pago registrado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo registrar el pago. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Registrar pago</DialogTitle>
        <DialogDescription>
          {person} pagó {formatMoney(payment.amount)} por {payment.concept}, con vencimiento el{' '}
          {formatDay(payment.due_date, { day: 'numeric', month: 'long' })}.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor={`${payment.id}-method`}>Medio de pago</Label>
        <select id={`${payment.id}-method`} value={method} onChange={(e) => setMethod(e.target.value)} className="field w-full">
          {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${payment.id}-paid-at`}>Fecha de pago</Label>
        <input id={`${payment.id}-paid-at`} type="date" required value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className="field w-full" />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Registrar pago'}</Button>
      </DialogFooter>
    </form>
  )
}
