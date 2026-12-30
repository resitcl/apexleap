import { WelcomeNotes, WelcomeScreen } from '@/components/athlete/WelcomeScreen'
import type { OnboardingClub } from '@/lib/athlete-enrollment-shared'

/** Mientras el club no confirma la transferencia o el efectivo del primer pago (suscripción pending_payment). */
export function PendingAdminPaymentScreen({ club, planName }: { club: OnboardingClub; planName: string | null }) {
  return (
    <WelcomeScreen
      club={club}
      title="Pago pendiente de confirmación"
      description="Tu inscripción está registrada, pero el administrador debe confirmar tu pago (transferencia, efectivo u otro medio que no se acredita al instante)."
    >
      <WelcomeNotes
        items={[
          {
            title: 'Sin acceso al portal',
            text: 'Mientras el pago no sea confirmado, no podrás usar horarios, asistencia ni el resto de la plataforma.',
          },
          {
            title: planName ? `Plan: ${planName}` : 'Plan registrado',
            text: 'Cuando la administración confirme tu pago, entrarás automáticamente al portal. Puedes cerrar esta página y volver más tarde.',
          },
        ]}
      />
      <p className="text-muted-foreground">Si crees que es un error, contacta al administrador de {club.name}.</p>
    </WelcomeScreen>
  )
}
