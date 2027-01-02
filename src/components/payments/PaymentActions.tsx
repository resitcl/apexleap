'use client'

import { useState } from 'react'
import { BellRing, Pencil, Trash2, Undo2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deletePayment, voidPayment, withdrawPaymentNotice, type PaymentRow } from '@/lib/actions/payments'
import { formatDay, formatMoney } from '@/lib/format'
import type { LastReminder } from '@/lib/payment-reminders'
import { awaitsValidation, canVoidPayment, chargeWithoutPayment, isAnnounced, isGatewayPayment, UNPAID_STATUSES } from '@/lib/payment-status'
import { EditPaymentDialog } from './EditPaymentDialog'
import { PaymentRequestDialog } from './PaymentRequestDialog'
import { RegisterPaymentDialog } from './RegisterPaymentDialog'
import { ValidateTransferDialog } from './ValidateTransferDialog'

/** Lo que se puede hacer con un pago: lo urgente en un botón y el resto en «…». */
export function PaymentActions({ payment, lastReminder, canRequest, onProfile }: {
  payment: PaymentRow
  lastReminder?: LastReminder | null
  /** Enviar cobros es solo de quienes administran el club. */
  canRequest: boolean
  /** Se está mostrando dentro de la ficha: sobra el enlace a ella. */
  onProfile?: boolean
}) {
  const [dialog, setDialog] = useState<'register' | 'validate' | 'edit' | 'request' | 'withdraw' | 'void' | 'delete' | null>(null)
  const close = () => setDialog(null)

  const person = payment.athletes?.name ?? 'Alguien sin ficha'
  const unpaid = UNPAID_STATUSES.includes(payment.status)
  const toValidate = awaitsValidation(payment)
  const charge = chargeWithoutPayment(payment)

  return (
    <div className="flex items-center justify-end gap-1">
      {unpaid && (isGatewayPayment(payment) ? (
        <span className="px-3 text-xs text-subtle-foreground">Se confirma solo</span>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-primary hover:text-primary max-md:h-11"
          onClick={() => setDialog(toValidate ? 'validate' : 'register')}
        >
          {toValidate ? 'Validar' : 'Registrar pago'}
        </Button>
      ))}
      <RowMenu
        label={`Más acciones para el pago de ${person}`}
        items={[
          !onProfile && payment.athletes && { label: 'Ver ficha', icon: User, href: `/dashboard/athletes/${payment.athletes.id}` },
          unpaid && !toValidate && canRequest && !!payment.athletes?.email && { label: 'Solicitar pago', icon: BellRing, onSelect: () => setDialog('request') },
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          isAnnounced(payment) && { label: 'Anular aviso', icon: Undo2, onSelect: () => setDialog('withdraw') },
          canVoidPayment(payment) && { label: 'Anular pago', icon: Undo2, destructive: true, onSelect: () => setDialog('void') },
          payment.status !== 'paid' && { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDialog('delete') },
        ]}
      />

      <RegisterPaymentDialog payment={payment} person={person} open={dialog === 'register'} onClose={close} />
      <ValidateTransferDialog payment={payment} person={person} open={dialog === 'validate'} onClose={close} />
      <EditPaymentDialog payment={payment} open={dialog === 'edit'} onClose={close} />
      <PaymentRequestDialog
        athleteId={payment.athlete_id}
        person={person}
        lastReminder={lastReminder}
        open={dialog === 'request'}
        onClose={close}
      />
      <ConfirmDialog
        open={dialog === 'withdraw'}
        onClose={close}
        title={`¿Anular el aviso de ${person}?`}
        description="Hazlo si el dinero no llegó. La cuota vuelve a estar por cobrar y podrá pagarla por otro medio. Si es la de su inscripción, tendrá que elegir de nuevo su plan."
        action="Anular aviso"
        dismiss="Volver"
        run={async () => {
          const { error } = await withdrawPaymentNotice(payment.id, payment.notes)
          if (error) throw new Error(error)
        }}
        done="Aviso anulado"
        failed="No se pudo anular el aviso. Inténtalo de nuevo."
      />
      <ConfirmDialog
        open={dialog === 'void'}
        onClose={close}
        title={`¿Anular el pago de ${person}?`}
        description={`Hazlo si el dinero nunca llegó. Deja de contar en tus ingresos y vuelve a quedar por cobrar: ${formatMoney(charge.amount)} con vencimiento el ${formatDay(charge.due_date, { day: 'numeric', month: 'long', year: 'numeric' })}. Su plan no cambia y no se le avisa. Si no lo debe, después puedes eliminarlo.`}
        action="Anular pago"
        dismiss="Volver"
        destructive
        run={async () => {
          const { error } = await voidPayment(payment.id)
          if (error) throw new Error(error)
        }}
        done="Pago anulado: quedó por cobrar"
        failed="No se pudo anular el pago. Inténtalo de nuevo."
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar el pago de ${person}?`}
        description={`Son ${formatMoney(payment.amount)} por ${payment.concept}. Desaparece de la contabilidad y no se puede recuperar.${unpaid ? ' Si es el de su inscripción, tendrá que elegir de nuevo su plan.' : ''}`}
        action="Eliminar"
        destructive
        run={async () => {
          const result = await deletePayment(payment.id)
          if (result.ok === false) throw new Error(result.error)
        }}
        done="Pago eliminado"
        failed="No se pudo eliminar el pago. Inténtalo de nuevo."
      />
    </div>
  )
}
