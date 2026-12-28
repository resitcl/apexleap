'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { CheckCheck, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { bulkMarkAsPaid } from '@/lib/actions/payments'
import { cn } from '@/lib/utils'

export interface BulkPayableItem {
  id: string
  athleteName: string
  concept: string
  amount: number
  dueDate: string | null
  overdue: boolean
}

interface Props {
  /** Cuotas impagas de la página visible que se pueden confirmar a mano. */
  items: BulkPayableItem[]
  className?: string
}

const money = (value: number) => `$${Math.round(value).toLocaleString('es-CL')}`

/**
 * Confirmar varios pagos a la vez. Nada viene marcado: quien confirma elige cada cuota viendo
 * alumno, vencimiento y monto, y el botón final repite cuántas son y cuánto suman.
 */
export function BulkMarkAsPaidButton({ items, className }: Props) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)

  const chosen = items.filter((item) => selected.has(item.id))
  const total = chosen.reduce((sum, item) => sum + item.amount, 0)
  const allSelected = items.length > 0 && chosen.length === items.length

  function handleOpenChange(next: boolean) {
    if (loading) return
    setSelected(new Set())
    setOpen(next)
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  async function handleConfirm() {
    if (chosen.length === 0) return
    setLoading(true)
    try {
      const count = await bulkMarkAsPaid(chosen.map((item) => item.id))
      if (count === 0) toast.info('Esos pagos ya no estaban pendientes')
      else toast.success(count === 1 ? '1 pago marcado como pagado' : `${count} pagos marcados como pagados`)
      setSelected(new Set())
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al actualizar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {items.length > 1 && (
        <Button variant="outline" size="sm" onClick={() => handleOpenChange(true)} className={cn('gap-2', className)}>
          <CheckCheck className="w-4 h-4" />
          Marcar varios como pagados
        </Button>
      )}

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg" showCloseButton={!loading}>
          <DialogHeader>
            <DialogTitle>Marcar varios como pagados</DialogTitle>
            <DialogDescription>
              Elige las cuotas que ya recibiste. Quedarán pagadas con fecha de hoy y método «Manual», y a los
              alumnos les llegará el correo de confirmación si el club lo tiene activo.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {items.length} {items.length === 1 ? 'cuota impaga' : 'cuotas impagas'} en esta página
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)))}
              className="shrink-0 py-1 font-semibold text-foreground underline underline-offset-2 disabled:opacity-50"
            >
              {allSelected ? 'Quitar todas' : 'Elegir todas'}
            </button>
          </div>

          <ul className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
            {items.map((item) => {
              const isSelected = selected.has(item.id)
              return (
                <li key={item.id}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                      isSelected ? 'border-primary/50 bg-primary/5' : 'border-border hover:bg-muted/50',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={loading}
                      onChange={() => toggle(item.id)}
                      className="h-5 w-5 shrink-0 accent-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{item.athleteName}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.concept}</span>
                      {item.dueDate && (
                        <span className={cn('block text-xs', item.overdue ? 'text-destructive' : 'text-muted-foreground')}>
                          {item.overdue ? 'Venció' : 'Vence'} el{' '}
                          {new Date(`${item.dueDate}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-sm font-bold tabular-nums">{money(item.amount)}</span>
                  </label>
                </li>
              )
            })}
          </ul>

          <DialogFooter>
            <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={loading}>
              Cancelar
            </Button>
            <Button onClick={handleConfirm} disabled={loading || chosen.length === 0} className="gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {chosen.length === 0
                ? 'Elige al menos una'
                : `Marcar ${chosen.length} como ${chosen.length === 1 ? 'pagada' : 'pagadas'} · ${money(total)}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
