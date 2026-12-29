'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { exportAthletes } from '@/lib/actions/athletes'
import { todayYmd } from '@/lib/billing-utils'
import { downloadCsv } from '@/lib/csv'
import { errorText } from '@/lib/error-text'
import type { AthleteFilters } from './filters'

/** Descarga un CSV con todos los que cumplen los filtros, no solo los de la página visible. */
export function ExportAthletesButton({ filters }: { filters: AthleteFilters }) {
  const [loading, setLoading] = useState(false)

  async function download() {
    setLoading(true)
    try {
      const rows = await exportAthletes(filters)
      if (rows.length === 1) {
        toast.info('No hay nadie para exportar con estos filtros')
        return
      }
      downloadCsv(`alumnos-${todayYmd()}.csv`, rows)
      toast.success(`Lista exportada: ${rows.length - 1} en total`)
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
