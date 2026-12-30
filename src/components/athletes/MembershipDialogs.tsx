'use client'

import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { archiveAthlete, reactivateAthlete, suspendAthlete } from '@/lib/actions/athletes'

type Props = { athleteId: string; person: string; open: boolean; onClose: () => void }

/** Pausar a alguien por un tiempo o, si ya está en pausa, que vuelva. */
export function SuspendDialog({ athleteId, person, status, open, onClose }: Props & { status: string }) {
  return status === 'suspended' ? (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Reactivar a ${person}?`}
      description="Su plan sigue desde hoy. No se cobra el tiempo que estuvo en pausa."
      action="Reactivar"
      run={() => reactivateAthlete(athleteId)}
      done={`${person} vuelve a estar en actividad`}
      failed="No se pudo reactivar. Inténtalo de nuevo."
    />
  ) : (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Suspender a ${person}?`}
      description="Su plan queda en pausa y no se emiten cuotas nuevas. Lo que ya debe se mantiene. Puedes reactivarlo cuando vuelva a entrenar."
      action="Suspender"
      run={() => suspendAthlete(athleteId)}
      done={`El plan de ${person} quedó en pausa`}
      failed="No se pudo suspender. Inténtalo de nuevo."
    />
  )
}

/** Sacar a alguien del club sin borrar su historial. */
export function ArchiveDialog({ athleteId, person, open, onClose, onDone }: Props & { onDone?: () => void }) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Dar de baja a ${person}?`}
      description="Deja de aparecer en la lista y ya no podrá marcar asistencia. Sus pagos no se borran: siguen contando en los reportes."
      action="Dar de baja"
      destructive
      run={async () => {
        await archiveAthlete(athleteId)
        onDone?.()
      }}
      done={`${person} ya no está en la lista`}
      failed="No se pudo dar de baja. Inténtalo de nuevo."
    />
  )
}
