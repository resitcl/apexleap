'use client'

import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { categoryLabel, isExpired, statusLabel, type ClubDocument } from './documents'

/** Los documentos que se están viendo, tal como se ven. */
export function ExportDocumentsButton({ docs, today, athleteLabel, filename }: {
  docs: ClubDocument[]
  /** Hoy en el club, AAAA-MM-DD. */
  today: string
  /** «Alumno», «Jugador»… */
  athleteLabel: string
  filename: string
}) {
  function handleExport() {
    const headers = ['Nombre', 'Categoría', 'Estado', athleteLabel, 'Vencimiento']
    const rows = docs.map((d) => [
      d.name,
      categoryLabel(d.category),
      statusLabel(isExpired(d, today) ? 'expired' : d.status),
      d.athletes?.name ?? '—',
      d.expiry_date ? new Date(d.expiry_date + 'T12:00:00').toLocaleDateString('es-CL') : '—',
    ])
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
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
