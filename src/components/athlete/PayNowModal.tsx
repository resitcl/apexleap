'use client'

import { useState, useRef, useTransition, useEffect, type ChangeEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { PAYMENT_METHODS, PaymentMethodPicker, TransferPanel, type BankInfo, type TransferDelivery } from '@/components/athlete/PaymentParts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Callout } from '@/components/ui/page-kit'
import { createFlowCheckoutForSelfPayment, createMercadoPagoCheckoutForSelfPayment, submitSelfPayment, uploadTransferReceipt } from '@/lib/actions/athlete-enrollment'
import { TRANSFER_RECEIPT_MAX_BYTES } from '@/lib/constants'
import { errorText } from '@/lib/error-text'
import { formatMoney, formatPlanPrice } from '@/lib/format'
import { isOfflinePaymentMethod } from '@/lib/payment-methods'
import { buildWhatsAppTransferLink } from '@/lib/whatsapp-transfer'

export type DueCharge = {
  /** Se envía al servidor para que no cobre otra cuota distinta de la que se mostró. */
  paymentId: string | null
  concept: string
  amount: number
  /** El alumno ya avisó este pago. */
  inReview: boolean
  /** Lo avisó con comprobante: solo puede reenviarlo, no pagar además en línea. */
  receiptSent: boolean
}

interface PayNowModalProps {
  planName: string
  planPrice: number
  planCycle: string
  /** Cuota que se va a cobrar; null si no hay deuda (pago adelantado al precio del plan). */
  dueCharge?: DueCharge | null
  bankInfo?: BankInfo
  /** null/undefined = club sin `payment_settings` guardado (mostrar todos). [] = ninguno. */
  enabledMethods?: string[] | null
  cashInstructions?: string
  flowCheckoutUrl?: string | null
  mercadopagoCheckoutUrl?: string | null
  onClose: () => void
}

type Step = 'method' | 'done' | 'waiting'

export function PayNowModal({ planName, planPrice, planCycle, dueCharge: currentCharge, bankInfo, enabledMethods, cashInstructions, flowCheckoutUrl, mercadopagoCheckoutUrl, onClose }: PayNowModalProps) {
  // Al enviar, la página se refresca y `currentCharge` pasa a ser la cuota siguiente: la confirmación
  // debe seguir mostrando la que se acaba de pagar.
  const [sentCharge, setSentCharge] = useState<{ charge: DueCharge | null } | null>(null)
  const dueCharge = sentCharge ? sentCharge.charge : (currentCharge ?? null)
  const inReview = dueCharge?.inReview ?? false
  const receiptSent = dueCharge?.receiptSent ?? false
  const visibleMethods = PAYMENT_METHODS.filter(
    (m) => (!enabledMethods || enabledMethods.includes(m.id)) && (!receiptSent || isOfflinePaymentMethod(m.id)),
  )
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [step, setStep] = useState<Step>('method')
  const [selectedMethod, setSelectedMethod] = useState<string | null>(null)
  const isTransfer = selectedMethod === 'transfer'
  const [loading, setLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [transferDelivery, setTransferDelivery] = useState<TransferDelivery>('upload')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)
  const mountedRef = useRef(false)
  // ref además del state: el finally corre en un closure async y leería un state stale.
  const redirectingRef = useRef(false)

  // Deja la UI en estado estable "Redirigiendo…" y navega a la pasarela. No se debe volver
  // a renderizar tras esto (evita el crash React 19 de commit del DOM con navegación pendiente).
  function startGatewayRedirect(url: string) {
    redirectingRef.current = true
    setRedirecting(true)
    window.location.href = url
  }

  useEffect(() => {
    mountedRef.current = true
    // Safari iOS bfcache: si el usuario vuelve con "atrás" desde la pasarela, la página se
    // restaura congelada en "Redirigiendo…". Reactivamos el modal.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        redirectingRef.current = false
        setRedirecting(false)
        setLoading(false)
        setSentCharge(null)
      }
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      mountedRef.current = false
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  useEffect(() => {
    if (selectedMethod !== 'transfer') {
      setTransferDelivery('upload')
      setReceiptFile(null)
      setReceiptPreview(null)
    }
  }, [selectedMethod])

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { toast.error('Solo se permiten imágenes'); return }
    if (file.size > TRANSFER_RECEIPT_MAX_BYTES) {
      toast.error(
        `La imagen no puede superar ${TRANSFER_RECEIPT_MAX_BYTES / (1024 * 1024)} MB (límite al subir comprobantes)`
      )
      return
    }
    setReceiptFile(file)
    setReceiptPreview(URL.createObjectURL(file))
  }

  async function handleConfirm() {
    if (!selectedMethod) return
    const viaWhatsapp = isTransfer && transferDelivery === 'whatsapp'
    if (isTransfer && !viaWhatsapp && !receiptFile) {
      toast.error('Adjunta el comprobante o usa WhatsApp')
      return
    }

    const expectedPaymentId = dueCharge?.paymentId ?? null
    // El servidor no cobró: se muestra el motivo y se vuelve a cargar la cuota que corresponde.
    const showRejected = (message: string) => {
      toast.error(message)
      setSentCharge(null)
      setSelectedMethod(null)
      startTransition(() => { router.refresh() })
    }

    if (mountedRef.current) setLoading(true)
    setSentCharge({ charge: dueCharge })
    try {
      if (selectedMethod === 'flow') {
        try {
          const flow = await createFlowCheckoutForSelfPayment({ expectedPaymentId })
          if (flow.error) return showRejected(flow.error)
          if (!flow?.checkoutUrl) {
            throw new Error('No pudimos abrir Flow. Vuelve a intentarlo.')
          }
          startGatewayRedirect(flow.checkoutUrl)
          return
        } catch (flowErr) {
          // Fallback legacy: link manual configurado en ajustes.
          if (!flowCheckoutUrl) throw flowErr
          const legacy = await submitSelfPayment({ paymentMethod: selectedMethod, expectedPaymentId })
          if (legacy.error) return showRejected(legacy.error)
          startGatewayRedirect(flowCheckoutUrl)
        }
        return
      }

      if (selectedMethod === 'mercadopago') {
        try {
          const mp = await createMercadoPagoCheckoutForSelfPayment({ expectedPaymentId })
          if (mp.error) return showRejected(mp.error)
          if (!mp?.initPoint) throw new Error('No pudimos abrir Mercado Pago. Vuelve a intentarlo.')
          startGatewayRedirect(mp.initPoint)
          return
        } catch (mpErr) {
          // Fallback legacy: link de pago manual configurado en ajustes.
          if (!mercadopagoCheckoutUrl) throw mpErr
          const legacy = await submitSelfPayment({ paymentMethod: selectedMethod, expectedPaymentId })
          if (legacy.error) return showRejected(legacy.error)
          startGatewayRedirect(mercadopagoCheckoutUrl)
        }
        return
      }

      let receiptUrl: string | undefined
      let transferReceiptSource: 'upload' | 'whatsapp' | undefined
      if (isTransfer && viaWhatsapp) {
        transferReceiptSource = 'whatsapp'
      } else if (isTransfer && receiptFile) {
        const formData = new FormData()
        formData.append('file', receiptFile)
        const uploaded = await uploadTransferReceipt(formData)
        receiptUrl = uploaded.path
        transferReceiptSource = 'upload'
      }

      const result = await submitSelfPayment({
        paymentMethod: selectedMethod,
        receiptUrl,
        transferReceiptSource,
        expectedPaymentId,
      })
      if (result.error) return showRejected(result.error)
      if (mountedRef.current) {
        setStep(result.isTransfer ? 'waiting' : 'done')
      }
    } catch (err) {
      setSentCharge(null)
      toast.error(errorText(err, 'No pudimos procesar el pago. Vuelve a intentarlo.'))
    } finally {
      // No reactivar la UI si ya iniciamos la navegación a la pasarela.
      if (mountedRef.current && !redirectingRef.current) setLoading(false)
    }
  }

  function handleFinish() {
    startTransition(() => { router.refresh() })
    onClose()
  }

  // El servidor cobra la cuota pendiente más antigua por su propio monto (puede tener descuento), no
  // el precio del plan. Aquí se muestra ese mismo monto para que el alumno no transfiera otro.
  const amount = dueCharge?.amount ?? planPrice
  const amountLabel = formatMoney(amount)
  const chargeLabel = dueCharge
    ? `${dueCharge.concept} · ${amountLabel}`
    : `${planName} · ${formatPlanPrice(planPrice, planCycle)}`

  const waPhone = bankInfo?.whatsapp_phone?.trim()
  const waLink =
    isTransfer && waPhone
      ? buildWhatsAppTransferLink(
          waPhone,
          `Hola, envío comprobante de transferencia.\n\nPlan: ${planName}${dueCharge ? `\nCuota: ${dueCharge.concept}` : ''}\nMonto: ${amountLabel}`
        )
      : null

  return (
    // Mientras se procesa no se cierra: con tocar fuera se perdía de vista si el pago había salido.
    <Dialog open onOpenChange={(open) => { if (!open && !loading) onClose() }}>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] gap-5 overflow-y-auto">
        <div className="flex items-start gap-3">
          <DialogHeader className="min-w-0 flex-1 pr-0">
            <DialogTitle>Pagar cuota</DialogTitle>
            <DialogDescription>{chargeLabel}</DialogDescription>
          </DialogHeader>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="icon" disabled={loading} aria-label="Cerrar" className="-mt-2 -mr-2 text-muted-foreground">
              <X />
            </Button>
          </DialogClose>
        </div>

        {step === 'method' && (
          <>
            <PaymentMethodPicker
              legend="Selecciona tu método de pago"
              methods={visibleMethods}
              value={selectedMethod}
              onChange={setSelectedMethod}
            >
              {inReview && (
                <p className="rounded-xl bg-muted px-4 py-3">
                  {receiptSent
                    ? 'Ya avisaste este pago y está en revisión. Puedes reenviar el aviso. Para pagarlo en línea, pide a la administración que anule el aviso anterior.'
                    : 'Este pago está por confirmarse. Si prefieres, puedes pagarlo por otro medio.'}
                </p>
              )}
              {visibleMethods.length === 0 && !receiptSent && (
                <Callout>Todavía no hay medios de pago configurados. Escribe a la administración.</Callout>
              )}
            </PaymentMethodPicker>

            {isTransfer && (
              <TransferPanel
                bankInfo={bankInfo}
                amount={amount}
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
              />
            )}

            {selectedMethod === 'cash' && (
              <div className="rounded-xl border p-4">
                <h3 className="font-semibold">Instrucciones de pago en efectivo</h3>
                <p className="mt-1 break-words whitespace-pre-line">
                  {cashInstructions?.trim()
                    ? cashInstructions
                    : 'Paga en persona y la administración lo registrará.'}
                </p>
              </div>
            )}

            {/* Solo los medios que valida el administrador a mano; Flow y MercadoPago redirigen a la
                pasarela y se acreditan automáticamente. */}
            {selectedMethod && !isTransfer && selectedMethod !== 'flow' && selectedMethod !== 'mercadopago' && (
              <p className="text-muted-foreground">
                Al confirmar avisas el pago. La administración lo revisa y actualiza tu estado.
              </p>
            )}

            <Button
              type="button"
              size="lg"
              onClick={handleConfirm}
              disabled={
                !selectedMethod ||
                loading ||
                visibleMethods.length === 0 ||
                (isTransfer && transferDelivery === 'upload' && !receiptFile) ||
                (isTransfer && transferDelivery === 'whatsapp' && !waLink)
              }
              className="w-full"
            >
              {(redirecting || loading) && <Loader2 aria-hidden className="animate-spin" />}
              {redirecting
                ? `Redirigiendo a ${selectedMethod === 'flow' ? 'Flow' : 'Mercado Pago'}…`
                : loading
                  ? 'Procesando…'
                  : isTransfer ? 'Enviar comprobante' : 'Confirmar pago'}
            </Button>
          </>
        )}

        {step === 'waiting' && (
          <PaymentSent title="Comprobante enviado" button="Entendido" onFinish={handleFinish}>
            Tu comprobante le llegó a la administración. El pago queda como <strong className="font-medium text-foreground">Pendiente</strong> hasta que lo revisen.
          </PaymentSent>
        )}

        {step === 'done' && (
          <PaymentSent title="Solicitud registrada" button="Ver mis pagos" onFinish={handleFinish}>
            Tu solicitud de pago quedó registrada como <strong className="font-medium text-foreground">Pendiente</strong>. Un administrador la confirmará pronto.
          </PaymentSent>
        )}
      </DialogContent>
    </Dialog>
  )
}

function PaymentSent({ title, children, button, onFinish }: { title: string; children: ReactNode; button: string; onFinish: () => void }) {
  return (
    <>
      <div className="rounded-xl border p-4">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-1 text-muted-foreground">{children}</p>
      </div>
      <Button type="button" size="lg" onClick={onFinish} className="w-full">{button}</Button>
    </>
  )
}
