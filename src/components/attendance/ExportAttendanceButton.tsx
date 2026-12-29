'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { getAttendanceHistory } from '@/lib/actions/attendance'
import { formatInClubZone, todayYmd } from '@/lib/billing-utils'
import { downloadCsv } from '@/lib/csv'
import { errorText } from '@/lib/error-text'
import { plural } from '@/lib/format'

const HEADERS = ['Nombre', 'Clase', 'Fecha', 'Hora', 'Válida', 'Con ubicación']

type AttendanceFilters = Pick<Parameters<typeof getAttendanceHistory>[0] & object, 'from' | 'to' | 'scheduleId' | 'athleteId' | 'categoryId'>

/** Descarga un CSV con todas las asistencias que cumplen los filtros, no solo las de la página visible. */
export function ExportAttendanceButton({ filters, timeZone }: { filters: AttendanceFilters; timeZone: string }) {
  const [loading, setLoading] = useState(false)

  async function download() {
    setLoading(true)
    try {
      const { records } = await getAttendanceHistory(filters)
      if (records.length === 0) {
        toast.info('No hay asistencias para exportar en este período')
        return
      }
      const rows = records.map((r) => [
        r.athletes?.name ?? '',
        r.schedules?.name ?? '',
        formatInClubZone(r.checked_in_at, { day: '2-digit', month: '2-digit', year: 'numeric' }, timeZone),
        formatInClubZone(r.checked_in_at, { hour: '2-digit', minute: '2-digit' }, timeZone),
        r.is_valid ? 'Sí' : 'No',
        r.check_in_lat ? 'Sí' : 'No',
      ])
      downloadCsv(`asistencia-${todayYmd(timeZone)}.csv`, [HEADERS, ...rows])
      toast.success(plural(records.length, 'registro exportado', 'registros exportados'))
    } catch (err) {
      toast.error(errorText(err, 'No se pudo exportar. Inténtalo de nuevo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button type="button" variant="outline" onClick={download} disabled={loading}>
      <Download />
      {loading ? 'Exportando…' : 'Exportar esta lista'}
    </Button>
  )
}
