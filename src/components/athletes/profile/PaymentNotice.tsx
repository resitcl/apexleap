'use client'

import { useState } from 'react'
import { PaymentRequestDialog } from '@/components/payments/PaymentRequestDialog'
import { ValidateTransferDialog, type TransferPayment } from '@/components/payments/ValidateTransferDialog'
import { Button } from '@/components/ui/button'
import type { LastReminder } from '@/lib/payment-reminders'

/** Botones de los avisos de cobro que encabezan la ficha. */

export function RequestPaymentButton(props: { athleteId: string; person: string; debt: number; lastReminder?: LastReminder }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" className="text-foreground" onClick={() => setOpen(true)}>Solicitar pago</Button>
      <PaymentRequestDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function ValidateTransferButton(props: { payment: TransferPayment; person: string; billingDay: number | null }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" className="text-foreground" onClick={() => setOpen(true)}>Validar transferencia</Button>
      <ValidateTransferDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
