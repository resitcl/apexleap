'use client'

import { useState } from 'react'
import { BellRing, CheckCheck, PauseCircle, PlayCircle, UserX, Wallet } from 'lucide-react'
import { PaymentRequestDialog } from '@/components/payments/PaymentRequestDialog'
import { ValidateTransferDialog } from '@/components/payments/ValidateTransferDialog'
import { RowMenu } from '@/components/ui/row-menu'
import type { AthleteListItem } from '@/lib/athlete-list'
import type { LastReminder } from '@/lib/payment-reminders'
import { ArchiveDialog, SuspendDialog } from './MembershipDialogs'

/** Menú «…» de un alumno en la lista. */
export function AthleteRowActions({ athlete, lastReminder, canCharge, canRequest }: {
  athlete: AthleteListItem
  lastReminder?: LastReminder
  /** Registrar y validar pagos exige permiso de finanzas. */
  canCharge: boolean
  /** Enviar cobros es solo de quienes administran el club. */
  canRequest: boolean
}) {
  const [dialog, setDialog] = useState<'validate' | 'request' | 'suspend' | 'archive' | null>(null)
  const { id, name, status, transfer } = athlete
  const common = { person: name, onClose: () => setDialog(null) }
  const suspended = status === 'suspended'

  return (
    <>
      <RowMenu
        label={`Acciones para ${name}`}
        items={[
          canCharge && !!transfer && { label: 'Validar transferencia', icon: CheckCheck, onSelect: () => setDialog('validate') },
          canCharge && { label: 'Registrar pago', icon: Wallet, href: `/dashboard/payments/new?athleteId=${id}` },
          canRequest && { label: athlete.email ? 'Solicitar pago' : 'Solicitar pago (sin correo)', icon: BellRing, disabled: !athlete.email, onSelect: () => setDialog('request') },
          { label: suspended ? 'Reactivar' : 'Suspender', icon: suspended ? PlayCircle : PauseCircle, onSelect: () => setDialog('suspend') },
          { label: 'Dar de baja', icon: UserX, destructive: true, onSelect: () => setDialog('archive') },
        ]}
      />
      {transfer && (
        <ValidateTransferDialog {...common} payment={transfer} billingDay={athlete.billingDay} open={dialog === 'validate'} />
      )}
      <PaymentRequestDialog {...common} athleteId={id} debt={athlete.debt} lastReminder={lastReminder} open={dialog === 'request'} />
      <SuspendDialog {...common} athleteId={id} status={status} open={dialog === 'suspend'} />
      <ArchiveDialog {...common} athleteId={id} open={dialog === 'archive'} />
    </>
  )
}
