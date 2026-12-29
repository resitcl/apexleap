'use client'

import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { formatInClubZone, todayYmd } from '@/lib/billing-utils'
import { plural } from '@/lib/format'

interface AttendanceRecord {
  checked_in_at: string
  is_valid: boolean
  check_in_lat: number | null
  athletes: { name: string } | null
  schedules: { name: string } | null
}

export function ExportAttendanceButton({ records, timeZone }: { records: AttendanceRecord[]; timeZone: string }) {
  function handleExport() {
    if (records.length === 0) { toast.error('No hay asistencia para exportar en este período.'); return }

    const headers = ['Nombre', 'Clase', 'Fecha', 'Hora', 'Válida', 'Con ubicación']
    const rows = records.map((r) => [
      r.athletes?.name ?? '',
      r.schedules?.name ?? '',
      formatInClubZone(r.checked_in_at, { day: '2-digit', month: '2-digit', year: 'numeric' }, timeZone),
      formatInClubZone(r.checked_in_at, { hour: '2-digit', minute: '2-digit' }, timeZone),
      r.is_valid ? 'Sí' : 'No',
      r.check_in_lat ? 'Sí' : 'No',
    ])

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `asistencia-${todayYmd(timeZone)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(plural(records.length, 'registro exportado', 'registros exportados'))
  }

  return (
    <Button type="button" variant="outline" onClick={handleExport}>
      <Download />
      Exportar
    </Button>
  )
}
