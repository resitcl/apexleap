'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Pencil, Power, QrCode, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { errorText } from '@/lib/error-text'
import { RowMenu } from '@/components/ui/row-menu'
import { EditVenueForm, type EditableVenue } from '@/components/venues/EditVenueForm'
import { VenueQRCode } from '@/components/venues/VenueQRCode'
import { deleteVenue, updateVenue } from '@/lib/actions/venues'

/** Lo que se puede hacer con una sede: su código QR a la vista y el resto en «…». */
export function VenueActions({ venue, clubName, clubSlug }: {
  venue: EditableVenue & { is_active: boolean; qr_token: string | null }
  clubName: string
  clubSlug: string
}) {
  const [dialog, setDialog] = useState<'qr' | 'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)

  async function toggle() {
    try {
      await updateVenue(venue.id, { is_active: !venue.is_active })
      toast.success(venue.is_active ? 'Sede desactivada' : 'Sede activada')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo cambiar el estado de la sede. Inténtalo de nuevo.'))
    }
  }

  return (
    <div className="flex items-center gap-1">
      <Button type="button" variant="outline" size="sm" onClick={() => setDialog('qr')} className="max-md:size-11 max-md:p-0">
        <QrCode />
        <span className="max-md:sr-only">Código QR</span>
      </Button>
      <RowMenu
        label={`Más acciones de ${venue.name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: venue.is_active ? 'Desactivar' : 'Activar', icon: Power, onSelect: toggle },
          { label: 'Eliminar', icon: Trash2, onSelect: () => setDialog('delete'), destructive: true },
        ]}
      />

      <EditVenueForm venue={venue} open={dialog === 'edit'} onClose={close} />

      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar ${venue.name}?`}
        description="No se puede deshacer. Si solo quieres dejar de usarla, desactívala."
        action="Eliminar sede"
        destructive
        run={() => deleteVenue(venue.id)}
        done="Sede eliminada"
        failed="No se pudo eliminar la sede. Si tiene clases, cámbialas de sede o desactívala."
      />

      <Dialog open={dialog === 'qr'} onOpenChange={close}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Código QR de {venue.name}</DialogTitle>
            <DialogDescription>
              {venue.lat && venue.lng
                ? 'Imprímelo y déjalo a la vista en la entrada. Es siempre el mismo.'
                : 'Falta ubicar esta sede en el mapa. Hasta entonces, el código no marca asistencia: hazlo en Editar.'}
            </DialogDescription>
          </DialogHeader>
          <VenueQRCode token={venue.qr_token} venueId={venue.id} venueName={venue.name} clubName={clubName} clubSlug={clubSlug} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
