'use client'

import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { categoryLabel, conditionLabel, type InventoryItem } from './items'

export function ExportInventoryButton({ items, filename }: { items: InventoryItem[]; filename: string }) {
  function handleExport() {
    const headers = ['Nombre', 'Categoría', 'Condición', 'Cantidad', 'Stock mín.', 'Precio unit.', 'Valor total', 'Asignado a', 'Valor asignado', 'N° Serie', 'Fecha compra', 'Notas']
    const rows = items.map((item) => {
      const totalValue = item.purchase_price != null ? item.purchase_price * item.quantity : ''
      const assignedTo = item.athletes?.name ?? ''
      return [
        item.name,
        categoryLabel(item.category),
        conditionLabel(item.condition),
        item.quantity,
        item.quantity_min,
        item.purchase_price ?? '',
        totalValue,
        assignedTo,
        assignedTo ? totalValue : '',
        item.serial_number ?? '',
        item.purchase_date ?? '',
        item.notes ?? '',
      ]
    })

    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Button type="button" variant="outline" onClick={handleExport}>
      <Download />
      Exportar
    </Button>
  )
}
