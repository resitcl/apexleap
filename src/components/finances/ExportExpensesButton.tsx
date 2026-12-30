'use client'

import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { plural } from '@/lib/format'
import { downloadCsv } from '@/lib/csv'
import { expenseCategoryLabel, supplierName } from './labels'

interface Expense {
  concept: string
  amount: number | string
  category: string
  date: string
  paid_to: string | null
  notes: string | null
  receipt_url?: string | null
  suppliers?: unknown
}

export function ExportExpensesButton({ expenses, month }: { expenses: Expense[]; month: string }) {
  function download() {
    if (expenses.length === 0) { toast.error('No hay gastos que exportar'); return }
    try {
      downloadCsv(`gastos-${month}.csv`, [
        ['Concepto', 'Categoría', 'Monto', 'Fecha', 'Pagado a', 'Proveedor', 'Comprobante', 'Notas'],
        ...expenses.map((e) => [
          e.concept,
          expenseCategoryLabel(e.category),
          Number(e.amount),
          new Date(`${e.date}T12:00:00`).toLocaleDateString('es-CL'),
          e.paid_to ?? '',
          supplierName(e.suppliers),
          (e.receipt_url ?? '').trim(),
          e.notes ?? '',
        ]),
      ])
      toast.success(plural(expenses.length, 'gasto exportado', 'gastos exportados'))
    } catch {
      toast.error('No se pudo exportar. Inténtalo de nuevo.')
    }
  }

  return <Button type="button" variant="outline" onClick={download}><Download />Exportar gastos</Button>
}
