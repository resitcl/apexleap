'use client'

import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { archiveAthlete, reactivateAthlete, restoreAthlete, suspendAthlete } from '@/lib/actions/athletes'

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

/** Sacar a alguien de la academia sin borrar su historial. Su cuenta para entrar sí se borra. */
export function ArchiveDialog({ athleteId, person, open, onClose, onDone }: Props & { onDone?: () => void }) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Dar de baja a ${person}?`}
      description="Deja de aparecer en la lista y su cuenta para entrar a la app se borra, salvo que la use para algo más. Sus pagos y su historial se guardan: si vuelve, reactiva su ficha desde el filtro «Dado de baja»."
      action="Dar de baja"
      destructive
      run={async () => {
        const { accountLeft } = await archiveAthlete(athleteId)
        onDone?.()
        if (accountLeft) return { unfinished: `${person} quedó de baja, pero no se pudo borrar su cuenta. Bórrala en Supabase, en Authentication.` }
      }}
      done={`${person} ya no está en la lista`}
      failed="No se pudo dar de baja. Inténtalo de nuevo."
    />
  )
}

/** Que vuelva alguien que se dio de baja. */
export function RestoreDialog({ athleteId, person, open, onClose }: Props) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Reactivar a ${person}?`}
      description="Vuelve a la lista y a la asistencia con todo su historial, pero sin plan: no se emiten cuotas hasta que le asignes uno. Si su cuenta se borró al darse de baja, tiene que registrarse otra vez con el mismo correo."
      action="Reactivar"
      run={() => restore(athleteId)}
      done={`${person} volvió a la lista`}
      failed="No se pudo reactivar. Inténtalo de nuevo."
    />
  )
}

/** Al crear una ficha con el correo de alguien que se dio de baja: quizás es la misma persona. */
export function FormerDialog({ athleteId, person, open, onClose, onRestored, onCreate }: Props & {
  onRestored: () => void
  /** Es otra persona: se crea la ficha como estaba escrita. */
  onCreate: () => void
}) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`¿Recuperar la ficha de ${person}?`}
      description="Tiene ese correo y se dio de baja. Si es la misma persona, vuelve con todo su historial, y lo que escribiste aquí no se guarda."
      action="Recuperar su ficha"
      dismiss="Crear otra"
      onDismiss={onCreate}
      run={async () => {
        await restore(athleteId)
        onRestored()
      }}
      done={`${person} volvió a la lista`}
      failed="No se pudo recuperar la ficha. Inténtalo de nuevo."
    />
  )
}

async function restore(athleteId: string) {
  const { error } = await restoreAthlete(athleteId)
  if (error) throw new Error(error)
}
