'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { CheckCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CheckList } from '@/components/ui/check-list'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { bulkMarkAsPaid, getPayments, type PaymentRow } from '@/lib/actions/payments'
import { todayYmd } from '@/lib/billing-utils'
import { errorText } from '@/lib/error-text'
import { formatDay, formatMoney, plural } from '@/lib/format'
import { isGatewayPayment } from '@/lib/payment-status'

const name = (p: PaymentRow) => p.athletes?.name ?? 'Sin ficha'

/**
 * Registrar varios pagos a la vez, por ejemplo después de revisar la cuenta del banco. Nada viene
 * marcado: quien confirma elige cada cuota, y el botón final repite cuántas son y cuánto suman.
 */
export function BulkMarkAsPaidButton() {
  const [open, setOpen] = useState(false)
  /** `null` mientras se cargan. */
  const [items, setItems] = useState<PaymentRow[] | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [saving, setSaving] = useState(false)

  const chosen = items?.filter((p) => selected.has(p.id)) ?? []
  const total = chosen.reduce((sum, p) => sum + Number(p.amount), 0)
  const today = todayYmd()

  async function show() {
    setItems(null)
    setSelected(new Set())
    setOpen(true)
    try {
      const { payments } = await getPayments({ status: 'open' })
      // Las de pasarela se confirman solas. Por nombre, para ir buscándolos en una cartola.
      setItems(payments.filter((p) => !isGatewayPayment(p)).sort((a, b) => name(a).localeCompare(name(b), 'es')))
    } catch (err) {
      toast.error(errorText(err, 'No se pudieron cargar las cuotas. Inténtalo de nuevo.'))
      setOpen(false)
    }
  }

  async function save() {
    setSaving(true)
    try {
      const count = await bulkMarkAsPaid(chosen.map((p) => p.id))
      if (count === 0) toast.info('Esas cuotas ya no estaban por cobrar')
      else toast.success(plural(count, 'pago registrado', 'pagos registrados'))
      setOpen(false)
    } catch (err) {
      toast.error(errorText(err, 'No se pudieron registrar los pagos. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={show}>
        <CheckCheck />
        Registrar varios pagos
      </Button>

      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next) }}>
        <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg" showCloseButton={!saving}>
          <DialogHeader>
            <DialogTitle>Registrar varios pagos</DialogTitle>
            <DialogDescription>
              Elige las cuotas que ya recibiste. Quedan pagadas con fecha de hoy, y a cada persona le llega el
              correo de confirmación si el club lo tiene activo.
            </DialogDescription>
          </DialogHeader>

          {!items ? (
            <p role="status" className="py-10 text-center text-muted-foreground">Cargando las cuotas por cobrar…</p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">No hay cuotas que se puedan registrar a mano.</p>
          ) : (
            <CheckList
              summary={plural(items.length, 'cuota por cobrar', 'cuotas por cobrar')}
              items={items.map((p) => ({
                id: p.id,
                title: name(p),
                detail: `${p.plans?.name ?? p.concept}, ${p.due_date < today ? 'venció' : 'vence'} el ${formatDay(p.due_date)}`,
                aside: formatMoney(p.amount),
              }))}
              selected={selected}
              onChange={setSelected}
              disabled={saving}
            />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              {items?.length === 0 ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!!items?.length && (
              <Button type="button" onClick={save} disabled={saving || chosen.length === 0}>
                {saving
                  ? 'Guardando…'
                  : chosen.length === 0
                    ? 'Elige al menos una'
                    : `Registrar ${plural(chosen.length, 'pago', 'pagos')}, ${formatMoney(total)}`}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
