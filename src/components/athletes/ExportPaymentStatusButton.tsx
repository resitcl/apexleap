'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { FileSpreadsheet, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const ENDPOINT = '/api/athletes/payment-status-export'

/**
 * Descarga el Excel de alumnos activos con su estado de pago, último pago y cuota del mes.
 * El archivo se arma en el servidor sobre TODOS los alumnos activos (no depende de la página ni
 * de los filtros de la tabla).
 */
export function ExportPaymentStatusButton({ className }: { className?: string }) {
  const [loading, setLoading] = useState(false)

  async function handleExport() {
    setLoading(true)
    try {
      const res = await fetch(ENDPOINT, { cache: 'no-store' })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? 'No se pudo generar el archivo')
      }
      const blob = await res.blob()
      const filename =
        /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'estado-pagos.xlsx'
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Estado de pagos exportado')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo generar el archivo')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn('gap-2', className)}
      onClick={handleExport}
      disabled={loading}
      title="Excel con los alumnos activos, su último pago y lo que deben pagar este mes"
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
      Estado de pagos
    </Button>
  )
}
