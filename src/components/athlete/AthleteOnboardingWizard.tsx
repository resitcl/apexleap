'use client'

import { useState, useRef, useTransition, useMemo, useEffect, type ChangeEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  OptionDot, PAYMENT_METHODS, PaymentMethodPicker, TransferPanel, optionClass, type TransferDelivery,
} from '@/components/athlete/PaymentParts'
import { PendingAdminPaymentScreen } from '@/components/athlete/PendingAdminPaymentScreen'
import { PersonalFields, type PersonalData } from '@/components/athlete/PersonalFields'
import { PlanDetails } from '@/components/athlete/PlanDetails'
import { WelcomeNotes, WelcomeScreen } from '@/components/athlete/WelcomeScreen'
import { Button } from '@/components/ui/button'
import { Callout, DataList, EmptyState, Panel } from '@/components/ui/page-kit'
import { enrollWithPayment, uploadTransferReceipt, saveRegistrationContact } from '@/lib/actions/athlete-enrollment'
import type { OnboardingData } from '@/lib/athlete-enrollment-shared'
import { TRANSFER_RECEIPT_MAX_BYTES } from '@/lib/constants'
import { errorText } from '@/lib/error-text'
import { formatMoney, formatPlanPrice } from '@/lib/format'
import { cn } from '@/lib/utils'
import { buildWhatsAppTransferLink } from '@/lib/whatsapp-transfer'

/** Primero los pagos en línea y al final los que confirma el club. */
const METHOD_ORDER = ['mercadopago', 'flow', 'webpay', 'khipu', 'transfer', 'cash']

type Step = 'contact' | 'plan' | 'checkout' | 'done' | 'waiting'

export function AthleteOnboardingWizard({ data }: { data: OnboardingData }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // El paso "Tus datos" (teléfono + contacto de emergencia) va PRIMERO y se guarda antes de
  // elegir plan/pagar, para que el club tenga estos datos aunque el alumno no complete el pago.
  // Si ya vienen completos (reinscripción), se salta directo a elegir plan.
  const contactAlreadyComplete = !!(
    data.athlete?.phone &&
    data.athlete?.emergency_contact &&
    data.athlete?.emergency_phone
  )
  const [collectsContact] = useState(!contactAlreadyComplete)

  const [step, setStep] = useState<Step>(
    data.hasPendingPayment ? 'waiting' : collectsContact ? 'contact' : 'plan'
  )
  const [loading, setLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)

  // Contact step state (paso "Tus datos")
  const [savingContact, setSavingContact] = useState(false)
  const [contact, setContact] = useState<PersonalData>({
    name: data.athlete?.name ?? data.user.fullName ?? '',
    phone: data.athlete?.phone ?? '',
    birthDate: '',
    emergencyContact: data.athlete?.emergency_contact ?? '',
    emergencyPhone: data.athlete?.emergency_phone ?? '',
  })
  // ref además del state: el finally corre en un closure async y leería un state stale.
  const redirectingRef = useRef(false)

  useEffect(() => {
    // Safari iOS bfcache: si el usuario vuelve con "atrás" desde MercadoPago, reactivamos la UI.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        redirectingRef.current = false
        setRedirecting(false)
        setLoading(false)
      }
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  // Los medios vienen resueltos desde el servidor: el cliente no recibe la configuración de pagos
  // del club (ahí viven las llaves secretas de las pasarelas).
  const enabledPaymentIds = data.enrollmentPaymentMethodIds
  const visiblePaymentMethods = useMemo(
    () => METHOD_ORDER.flatMap((id) => PAYMENT_METHODS.filter((pm) => pm.id === id && enabledPaymentIds.includes(id))),
    [enabledPaymentIds]
  )

  // Plan state
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<string | null>(null)
  const isTransfer = paymentMethod === 'transfer'

  useEffect(() => {
    if (step !== 'checkout' || !paymentMethod) return
    if (!visiblePaymentMethods.some((m) => m.id === paymentMethod)) {
      setPaymentMethod(null)
    }
  }, [step, paymentMethod, visiblePaymentMethods])

  useEffect(() => {
    if (paymentMethod !== 'transfer') {
      setTransferDelivery('upload')
      setReceiptFile(null)
      setReceiptPreview(null)
    }
  }, [paymentMethod])

  // Transfer receipt: subir imagen o enviar por WhatsApp (si el club configuró número)
  const [transferDelivery, setTransferDelivery] = useState<TransferDelivery>('upload')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)

  const clubName = data.club.name

  // ─── Handlers ───────────────────────────────────────────────────────────

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Solo se permiten imágenes (JPG, PNG, etc.)')
      return
    }
    if (file.size > TRANSFER_RECEIPT_MAX_BYTES) {
      toast.error(
        `La imagen no puede superar ${TRANSFER_RECEIPT_MAX_BYTES / (1024 * 1024)} MB (límite de la plataforma al subir comprobantes)`
      )
      return
    }
    setReceiptFile(file)
    setReceiptPreview(URL.createObjectURL(file))
  }

  const isContactComplete =
    contact.name.trim() && contact.phone.trim() && contact.emergencyContact.trim() && contact.emergencyPhone.trim()

  async function handleSaveContact() {
    if (!isContactComplete) {
      toast.error('Completa tu teléfono y contacto de emergencia para continuar')
      return
    }
    setSavingContact(true)
    try {
      const result = await saveRegistrationContact({
        name: contact.name.trim(),
        phone: contact.phone.trim(),
        emergency_contact: contact.emergencyContact.trim(),
        emergency_phone: contact.emergencyPhone.trim(),
      })
      if (result.error) {
        toast.error(result.error)
        return
      }
      setStep('plan')
    } catch (err) {
      toast.error(errorText(err, 'No pudimos guardar tus datos. Vuelve a intentarlo.'))
    } finally {
      setSavingContact(false)
    }
  }

  async function handleEnroll() {
    if (!selectedPlanId || !paymentMethod) return
    const viaWhatsapp = isTransfer && transferDelivery === 'whatsapp'
    if (isTransfer && !viaWhatsapp && !receiptFile) {
      toast.error('Adjunta el comprobante de transferencia o usa WhatsApp')
      return
    }

    setLoading(true)
    try {
      let receiptUrl: string | undefined
      let transferSource: 'upload' | 'whatsapp' | undefined

      if (isTransfer && viaWhatsapp) {
        transferSource = 'whatsapp'
      } else if (isTransfer && receiptFile) {
        const formData = new FormData()
        formData.append('file', receiptFile)
        const uploadResult = await uploadTransferReceipt(formData)
        receiptUrl = uploadResult.path
        transferSource = 'upload'
      }

      const result = await enrollWithPayment(
        selectedPlanId,
        paymentMethod,
        receiptUrl,
        transferSource
      )
      if (result.error) {
        // La página muestra en qué quedó la que ya estaba.
        toast.error(result.error)
        startTransition(() => router.refresh())
        return
      }
      // Pasarela online (MercadoPago / Flow): redirige al checkout. La página navega fuera; no cambiamos de paso.
      const gatewayUrl =
        (result as { initPoint?: string }).initPoint ?? (result as { checkoutUrl?: string }).checkoutUrl
      if (gatewayUrl) {
        // Deja la UI en "Redirigiendo…" y navega; no volvemos a renderizar tras esto.
        redirectingRef.current = true
        setRedirecting(true)
        window.location.href = gatewayUrl
        return
      }
      // Transferencia y efectivo quedan esperando la confirmación del admin: nunca "cuenta activada".
      setStep(result.pendingConfirmation === false ? 'done' : 'waiting')
    } catch (err) {
      toast.error(errorText(err, 'No pudimos completar tu inscripción. Vuelve a intentarlo.'))
    } finally {
      // No reactivar la UI si ya iniciamos la navegación a la pasarela.
      if (!redirectingRef.current) setLoading(false)
    }
  }

  function handleFinish() {
    startTransition(() => {
      router.refresh()
    })
  }

  // ─── Pantallas ──────────────────────────────────────────────────────────

  const totalSteps = collectsContact ? 3 : 2
  const selectedPlan = data.plans.find((p) => p.id === selectedPlanId) ?? null

  if (step === 'contact') {
    return (
      <WelcomeScreen
        club={data.club}
        step={{ current: 1, total: totalSteps }}
        title="Tus datos"
        description="Antes de elegir tu plan, déjanos cómo contactarte y a quién avisar ante una emergencia."
      >
        <PersonalFields
          data={contact}
          onChange={(patch) => setContact((prev) => ({ ...prev, ...patch }))}
          required={['name', 'phone', 'emergencyContact', 'emergencyPhone']}
          withBirthDate={false}
        />
        <Button size="lg" onClick={handleSaveContact} disabled={!isContactComplete || savingContact}>
          {savingContact ? 'Guardando…' : 'Continuar'}
        </Button>
      </WelcomeScreen>
    )
  }

  if (step === 'plan' || (step === 'checkout' && !selectedPlan)) {
    return (
      <WelcomeScreen
        wide
        club={data.club}
        step={{ current: totalSteps - 1, total: totalSteps }}
        title="Elige tu plan"
        description="Selecciona un plan para activar tu cuenta y acceder a todas las funcionalidades."
      >
        {data.plans.length === 0 ? (
          <EmptyState title="No hay planes disponibles" description="Escribe a la administración para inscribirte." />
        ) : (
          <>
            <fieldset>
              <legend className="sr-only">Planes</legend>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.plans.map((plan) => (
                  <label key={plan.id} className={cn(optionClass, 'flex items-start gap-3')}>
                    <input
                      type="radio"
                      name="plan"
                      value={plan.id}
                      checked={selectedPlanId === plan.id}
                      onChange={() => setSelectedPlanId(plan.id)}
                      className="sr-only"
                    />
                    <PlanDetails plan={plan} />
                    <OptionDot checked={selectedPlanId === plan.id} />
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex gap-3">
              {collectsContact && <Button size="lg" variant="outline" onClick={() => setStep('contact')}>Atrás</Button>}
              <Button size="lg" onClick={() => setStep('checkout')} disabled={!selectedPlan} className="flex-1 sm:flex-none">
                Continuar al pago
              </Button>
            </div>
          </>
        )}
      </WelcomeScreen>
    )
  }

  if (step === 'checkout' && selectedPlan) {
    const total = (selectedPlan.price ?? 0) + (selectedPlan.enrollment_fee ?? 0)
    const waPhone = data.bankInfo?.whatsapp_phone?.trim()
    const waLink =
      waPhone && isTransfer
        ? buildWhatsAppTransferLink(
            waPhone,
            `Hola, envío comprobante de transferencia.\n\nClub: ${clubName}\nPlan: ${selectedPlan.name}\nTotal: $${total.toLocaleString('es-CL')}\nAtleta: ${data.user.fullName || '—'}`
          )
        : null

    return (
      <WelcomeScreen
        club={data.club}
        step={{ current: totalSteps, total: totalSteps }}
        title="Confirma tu pago"
        description="Revisa el resumen y elige tu medio de pago."
      >
        <Panel title="Resumen">
          <DataList
            items={[
              { label: selectedPlan.name, value: formatPlanPrice(selectedPlan.price, selectedPlan.billing_cycle) },
              !!selectedPlan.enrollment_fee && selectedPlan.enrollment_fee > 0 && { label: 'Matrícula', value: formatMoney(selectedPlan.enrollment_fee) },
            ]}
          />
          <p className="mt-3 flex justify-between gap-4 border-t pt-3 text-base font-semibold">
            Total <span className="tabular-nums">{formatMoney(total)}</span>
          </p>
        </Panel>

        <PaymentMethodPicker legend="Medio de pago" methods={visiblePaymentMethods} value={paymentMethod} onChange={setPaymentMethod}>
          {visiblePaymentMethods.length === 0 && (
            <Callout>Todavía no hay medios de pago habilitados. Escribe a la administración.</Callout>
          )}
        </PaymentMethodPicker>

        {isTransfer && (
          <TransferPanel
            bankInfo={data.bankInfo}
            amount={total}
            waLink={waLink}
            delivery={transferDelivery}
            onDeliveryChange={(delivery) => {
              setTransferDelivery(delivery)
              if (delivery === 'whatsapp') {
                setReceiptFile(null)
                setReceiptPreview(null)
              }
            }}
            receipt={receiptPreview ? { preview: receiptPreview, name: receiptFile?.name } : null}
            onFileChange={handleFileChange}
            uploadHint={`Una vez realizada la transferencia, adjunta una imagen del comprobante (máx. ${TRANSFER_RECEIPT_MAX_BYTES / (1024 * 1024)} MB). El administrador la revisará y activará tu cuenta.`}
          />
        )}

        <div className="flex gap-3">
          <Button size="lg" variant="outline" onClick={() => setStep('plan')} disabled={loading}>Atrás</Button>
          <Button
            size="lg"
            className="flex-1"
            onClick={handleEnroll}
            disabled={
              loading ||
              visiblePaymentMethods.length === 0 ||
              !paymentMethod ||
              (isTransfer && transferDelivery === 'upload' && !receiptFile) ||
              (isTransfer && transferDelivery === 'whatsapp' && !waLink)
            }
          >
            {(redirecting || loading) && <Loader2 aria-hidden className="animate-spin" />}
            {redirecting
              ? `Redirigiendo a ${paymentMethod === 'flow' ? 'Flow' : 'Mercado Pago'}…`
              : loading
                ? 'Procesando…'
                : isTransfer ? 'Enviar comprobante' : 'Confirmar pago'}
          </Button>
        </div>
      </WelcomeScreen>
    )
  }

  if (step === 'done') {
    return (
      <WelcomeScreen club={data.club} title="Todo listo" description={`Tu cuenta en ${clubName} está activa.`}>
        <Panel title="Ahora puedes">
          <ul className="list-disc space-y-1.5 pl-5 marker:text-subtle-foreground">
            <li>Ver los horarios de clases y los eventos</li>
            <li>Marcar tu asistencia con el código QR</li>
            <li>Seguir tu progreso</li>
            <li>Revisar tus pagos y tu plan</li>
          </ul>
        </Panel>
        <Button size="lg" onClick={handleFinish} disabled={isPending}>{isPending ? 'Entrando…' : 'Entrar al portal'}</Button>
      </WelcomeScreen>
    )
  }

  // Volvió a entrar mientras espera: no se sabe si transfirió o paga en efectivo.
  if (!paymentMethod) {
    return <PendingAdminPaymentScreen club={data.club} planName={data.pendingPaymentPlanName} />
  }

  return (
    <WelcomeScreen
      club={data.club}
      title={paymentMethod === 'cash' ? 'Inscripción registrada' : 'Comprobante enviado'}
      description={
        paymentMethod === 'cash'
          ? `Paga en efectivo en ${clubName} para completar tu inscripción.`
          : `Tu comprobante fue enviado al equipo de ${clubName}.`
      }
    >
      <WelcomeNotes
        items={[
          {
            title: 'Pendiente de confirmación',
            text: 'El administrador verificará tu pago. Una vez confirmado, tu cuenta se activará automáticamente y podrás acceder a todas las funcionalidades.',
          },
          {
            title: selectedPlan ? `Plan: ${selectedPlan.name}` : 'Plan registrado',
            text: 'Tu suscripción quedó registrada. Solo falta la validación del pago.',
          },
        ]}
      />
      <p className="text-muted-foreground">Puedes cerrar esta página. Recibirás acceso automáticamente cuando el pago sea confirmado.</p>
    </WelcomeScreen>
  )
}
