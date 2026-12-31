'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Callout } from '@/components/ui/page-kit'
import { setAthleteBillingDay } from '@/lib/actions/athletes'
import { confirmTransferPayment, getReceiptSignedUrl } from '@/lib/actions/payments'
import {
  calculateNextPeriodStart,
  calculatePeriodStartForPayment,
  parseYmd,
  todayYmd,
  ymdFromDate,
  type BillingCycle,
} from '@/lib/billing-utils'
import { errorText } from '@/lib/error-text'
import { formatDay, formatMoney } from '@/lib/format'
import { receiptPath } from '@/lib/self-pay'

export type TransferPayment = {
  id: string
  concept: string
  amount: number
  due_date: string
  notes: string | null
  athlete_id: string
  period_start?: string | null
  plans?: { name: string; billing_cycle?: string } | null
}

type Props = {
  payment: TransferPayment
  person: string
  /** Día de cobro guardado en la suscripción. Si falta, sale del período de la cuota. */
  billingDay?: number | null
}

const LONG: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }

/** Revisar el comprobante de una transferencia y darla por recibida. */
export function ValidateTransferDialog({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <ValidateForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function ValidateForm({ payment, person, billingDay, onClose }: Props & { onClose: () => void }) {
  const expected = Math.round(Number(payment.amount) || 0)
  const cycle = (payment.plans?.billing_cycle ?? 'monthly') as BillingCycle
  const currentDay = resolveBillingDay(payment, billingDay)

  const [amount, setAmount] = useState(String(expected))
  const [paidAt, setPaidAt] = useState(() => todayYmd())
  const [day, setDay] = useState(currentDay)
  const [saving, setSaving] = useState(false)

  const received = Number(amount)
  const difference = amount === '' ? 0 : received - expected
  const next = nextBilling(currentDay, cycle, payment.period_start)
  const dayChanged = day !== null && day !== currentDay

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await confirmTransferPayment(payment.id, paidAt, received)
      // El día de cobro se cambia después: al confirmar se crea la suscripción activa que lo guarda.
      const moved = !dayChanged || await setAthleteBillingDay(payment.athlete_id, day).then(() => true, () => false)
      if (moved) toast.success('Pago confirmado')
      else toast.warning('El pago quedó confirmado, pero no se pudo cambiar el día de cobro. Cámbialo desde su ficha.')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo confirmar el pago. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Validar transferencia</DialogTitle>
        <DialogDescription>
          {person}, {payment.plans?.name ?? payment.concept}. Son {formatMoney(expected)} y vence el {formatDay(payment.due_date, LONG)}.
        </DialogDescription>
      </DialogHeader>

      <Receipt reference={receiptReference(payment.notes)} person={person} />

      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${payment.id}-received`}>Monto recibido</Label>
          <input
            id={`${payment.id}-received`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="field w-full"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${payment.id}-received-at`}>Fecha de pago</Label>
          <input id={`${payment.id}-received-at`} type="date" required value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className="field w-full" />
        </div>
        {difference !== 0 && (
          <p className="col-span-2 text-warning">
            Son {formatMoney(Math.abs(difference))} {difference < 0 ? 'menos' : 'más'} que lo cobrado. Se guarda el monto recibido y queda anotado en el pago.
          </p>
        )}
      </div>

      {cycle !== 'single' && currentDay !== null && (
        <div className="grid gap-1.5">
          <Label htmlFor={`${payment.id}-day`}>Día de cobro</Label>
          <select id={`${payment.id}-day`} value={day ?? currentDay} onChange={(e) => setDay(Number(e.target.value))} className="field w-full">
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d} de cada mes</option>)}
          </select>
          <p className="text-xs text-muted-foreground">
            {dayChanged
              ? `Desde ahora se le cobrará el día ${day}. No se genera deuda por los días de diferencia.`
              : `No cambia aunque pague atrasado.${next ? ` Próximo cobro: ${formatDay(next, LONG)}.` : ''}`}
          </p>
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Confirmando…' : `Confirmar ${formatMoney(received)}`}</Button>
      </DialogFooter>
    </form>
  )
}

/** El comprobante está en un almacén privado: se pide un enlace temporal cada vez que se abre. */
function Receipt({ reference, person }: { reference: string | null; person: string }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    if (!reference) return
    let cancelled = false
    getReceiptSignedUrl(reference).catch(() => null).then((signed) => { if (!cancelled) setUrl(signed) })
    return () => { cancelled = true }
  }, [reference])

  if (!reference) return <Callout>No adjuntó comprobante. Revisa tu cuenta bancaria antes de confirmar.</Callout>
  if (url === null) return <Callout tone="danger">No se pudo abrir el comprobante. Cierra esta ventana y vuelve a intentarlo.</Callout>
  return (
    <div className="grid gap-2">
      <div className="grid min-h-40 place-items-center overflow-hidden rounded-lg border bg-muted">
        {url && !broken
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={url} alt={`Comprobante de ${person}`} onError={() => setBroken(true)} className="max-h-72 w-full object-contain" />
          : <span className="px-4 text-center text-muted-foreground">{broken ? 'No se puede mostrar aquí. Ábrelo en grande.' : 'Abriendo el comprobante…'}</span>}
      </div>
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 justify-self-start font-medium text-primary hover:underline max-md:min-h-11">
          Ver en grande
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      )}
    </div>
  )
}

/** «Comprobante: <ruta>» en las notas, o una dirección suelta en los más antiguos. */
function receiptReference(notes: string | null): string | null {
  if (!notes) return null
  return receiptPath(notes) ?? notes.match(/https?:\/\/\S+/i)?.[0] ?? null
}

/** Nunca sale del día en que se pagó: así, pagar atrasado no corre los cobros siguientes. */
function resolveBillingDay(payment: TransferPayment, saved?: number | null): number | null {
  if (saved && saved >= 1) return Math.min(28, saved)
  const reference = payment.period_start || payment.due_date
  return reference ? Math.min(28, parseYmd(reference).getDate()) : null
}

function nextBilling(day: number | null, cycle: BillingCycle, periodStart?: string | null): string | null {
  if (cycle === 'single') return null
  const start = periodStart
    ? parseYmd(periodStart)
    : day ? calculatePeriodStartForPayment(day, new Date(), cycle, null).periodStart : null
  const next = start && calculateNextPeriodStart(start, cycle)
  return next ? ymdFromDate(next) : null
}
