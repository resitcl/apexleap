'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { errorText } from '@/lib/error-text'

const ENDPOINT = '/api/athletes/payment-status-export'
const FAILED = 'No se pudo generar el archivo. Inténtalo de nuevo.'

/**
 * Descarga el Excel de alumnos activos con su estado de pago, último pago y cuota del mes.
 * El archivo se arma en el servidor sobre TODOS los alumnos activos (no depende de la página ni
 * de los filtros de la tabla).
 */
export function ExportPaymentStatusButton() {
  const [loading, setLoading] = useState(false)

  async function download() {
    setLoading(true)
    try {
      const res = await fetch(ENDPOINT, { cache: 'no-store' })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? FAILED)
      }
      const blob = await res.blob()
      const filename = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'estado-pagos.xlsx'
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Estado de pagos exportado')
    } catch (e) {
      toast.error(errorText(e, FAILED))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button type="button" variant="outline" onClick={download} disabled={loading} title="Excel con el último pago y la cuota del mes de cada alumno activo">
      <FileSpreadsheet />
      {loading ? 'Exportando…' : 'Exportar estado de pagos'}
    </Button>
  )
}
