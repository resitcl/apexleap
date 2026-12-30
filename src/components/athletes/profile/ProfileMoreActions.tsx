'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BellRing, ClipboardCheck, Download, Mail, MessageSquare, PauseCircle, Pencil, PlayCircle, UserX } from 'lucide-react'
import { toast } from 'sonner'
import type { ScheduleOption } from '@/components/attendance/class-options'
import { PaymentRequestDialog } from '@/components/payments/PaymentRequestDialog'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { exportAthlete, sendAthleteInvitation } from '@/lib/actions/athletes'
import { downloadCsv } from '@/lib/csv'
import type { LastReminder } from '@/lib/payment-reminders'
import { plain } from '@/lib/search-text'
import { ArchiveDialog, SuspendDialog } from '../MembershipDialogs'
import { CheckInDialog } from './CheckInDialog'
import { MessageDialog } from './MessageDialog'

type Props = {
  athlete: { id: string; name: string; email: string | null; status: string; debt: number; hasAccount: boolean; archived: boolean }
  lastReminder?: LastReminder
  classes: ScheduleOption[]
  timeZone: string
  /** Enviar cobros y mensajes es solo de quienes administran el club. */
  canWrite: boolean
}

/** Lo que va dentro del «Más» de la ficha. De quien ya no está en el club solo queda exportar. */
export function ProfileMoreActions({ athlete, lastReminder, classes, timeZone, canWrite }: Props) {
  const router = useRouter()
  const [dialog, setDialog] = useState<'request' | 'checkIn' | 'message' | 'invite' | 'suspend' | 'archive' | null>(null)
  const { id, name, email, status, archived } = athlete
  const common = { athleteId: id, person: name, onClose: () => setDialog(null) }
  const suspended = status === 'suspended'

  async function download() {
    try {
      downloadCsv(`ficha-${plain(name).trim().replace(/\s+/g, '-')}.csv`, await exportAthlete(id))
    } catch {
      toast.error('No se pudo exportar la ficha. Inténtalo de nuevo.')
    }
  }

  const exportButton = <Button type="button" variant="outline" onClick={download}><Download />Exportar ficha</Button>
  if (archived) return exportButton

  return (
    <>
      {canWrite && (
        <Button type="button" variant="outline" disabled={!email} onClick={() => setDialog('request')}>
          <BellRing />{email ? 'Solicitar pago' : 'Solicitar pago (sin correo)'}
        </Button>
      )}
      <Button type="button" variant="outline" onClick={() => setDialog('checkIn')}><ClipboardCheck />Marcar asistencia</Button>
      {canWrite && (
        <Button type="button" variant="outline" disabled={!email} onClick={() => setDialog('message')}>
          <MessageSquare />{email ? 'Enviar mensaje' : 'Enviar mensaje (sin correo)'}
        </Button>
      )}
      {email && !athlete.hasAccount && (
        <Button type="button" variant="outline" onClick={() => setDialog('invite')}><Mail />Invitar al portal</Button>
      )}
      <Button asChild variant="outline"><Link href={`/dashboard/athletes/${id}/edit`}><Pencil />Editar datos</Link></Button>
      {exportButton}
      <div className="my-1.5 border-t" />
      <Button type="button" variant="outline" onClick={() => setDialog('suspend')}>
        {suspended ? <><PlayCircle />Reactivar</> : <><PauseCircle />Suspender</>}
      </Button>
      <Button type="button" variant="outline" className="!text-destructive [&_svg]:!text-destructive" onClick={() => setDialog('archive')}>
        <UserX />Dar de baja
      </Button>

      <PaymentRequestDialog {...common} debt={athlete.debt} lastReminder={lastReminder} open={dialog === 'request'} />
      <CheckInDialog {...common} classes={classes} timeZone={timeZone} open={dialog === 'checkIn'} />
      {email && <MessageDialog {...common} email={email} open={dialog === 'message'} />}
      <ConfirmDialog
        open={dialog === 'invite'}
        onClose={common.onClose}
        title={`¿Invitar a ${name} al portal?`}
        description={`Recibirá un correo en ${email} con el enlace para crear su cuenta. Ahí puede ver sus clases, sus pagos y sus datos.`}
        action="Enviar invitación"
        run={async () => {
          const result = await sendAthleteInvitation(id)
          if (!result.ok) throw new Error(result.error)
        }}
        done={`Invitación enviada a ${name}`}
        failed="No se pudo enviar la invitación. Inténtalo de nuevo."
      />
      <SuspendDialog {...common} status={status} open={dialog === 'suspend'} />
      <ArchiveDialog {...common} open={dialog === 'archive'} onDone={() => router.push('/dashboard/athletes')} />
    </>
  )
}
