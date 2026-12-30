'use client'

import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { plural } from '@/lib/format'
import { hhmm, shortWeekday } from './format'

interface Schedule {
  name: string
  day_of_week: number[]
  start_time: string
  end_time: string
  venue: string | null
  capacity: number | null
  description: string | null
  is_active: boolean
  attendance?: Array<{ athletes?: { name: string } | null }>
}

export function ExportSchedulesButton({ schedules, today }: {
  schedules: Schedule[]
  /** AAAA-MM-DD en la hora del club, para el nombre del archivo. */
  today: string
}) {
  function handleExport() {
    const headers = ['Nombre', 'Días', 'Inicio', 'Fin', 'Sede', 'Capacidad', 'Asistencias', 'Ocupación %', 'Asistentes', 'Descripción', 'Activa']
    const rows = schedules.map((s) => {
      const attendance = s.attendance ?? []
      return [
        s.name,
        s.day_of_week.map(shortWeekday).join(', '),
        hhmm(s.start_time),
        hhmm(s.end_time),
        s.venue ?? '',
        s.capacity ?? '',
        attendance.length,
        s.capacity ? `${Math.round((attendance.length / s.capacity) * 100)}%` : '',
        attendance.map((a) => a.athletes?.name ?? '').filter(Boolean).join('; '),
        s.description ?? '',
        s.is_active ? 'Sí' : 'No',
      ]
    })

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `clases-${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(plural(schedules.length, 'clase exportada', 'clases exportadas'))
  }

  return (
    <Button type="button" variant="outline" onClick={handleExport}>
      <Download />
      Exportar
    </Button>
  )
}
