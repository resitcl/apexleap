'use client'

import { useState } from 'react'
import { Paperclip, Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { deleteExpense } from '@/lib/actions/finances'
import { formatMoney } from '@/lib/format'
import { ExpenseDialog, type EditableExpense } from './ExpenseDialog'

/** Lo que se puede hacer con un gasto, en el «…» de su fila. */
export function ExpenseActions({ expense, receiptUrl }: { expense: EditableExpense; receiptUrl: string | null }) {
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <RowMenu
        label={`Acciones para ${expense.concept}`}
        items={[
          !!receiptUrl && { label: 'Ver comprobante', icon: Paperclip, onSelect: () => window.open(receiptUrl, '_blank', 'noopener,noreferrer') },
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDialog('delete') },
        ]}
      />
      <ExpenseDialog expense={expense} open={dialog === 'edit'} onClose={close} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title="¿Eliminar este gasto?"
        description={`Son ${formatMoney(expense.amount)} por ${expense.concept}. Deja de contar en el balance y no se puede recuperar.`}
        action="Eliminar"
        destructive
        run={() => deleteExpense(expense.id)}
        done="Gasto eliminado"
        failed="No se pudo eliminar el gasto. Inténtalo de nuevo."
      />
    </>
  )
}
