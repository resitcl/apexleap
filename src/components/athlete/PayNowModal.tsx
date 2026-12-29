'use client'

import { useState, useRef, useTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { 
  X, CreditCard, Upload, ImageIcon, CheckCircle2, Copy, Check,
  Clock, Loader2, ChevronRight,
  Banknote, Building2, Smartphone, Wallet, Landmark, MessageCircle,
} from 'lucide-react'
import { createFlowCheckoutForSelfPayment, createMercadoPagoCheckoutForSelfPayment, submitSelfPayment, uploadTransferReceipt } from '@/lib/actions/athlete-enrollment'
import { toast } from 'sonner'
import { buildWhatsAppTransferLink } from '@/lib/whatsapp-transfer'
import { isOfflinePaymentMethod } from '@/lib/payment-methods'
import { TRANSFER_RECEIPT_MAX_BYTES } from '@/lib/constants'
import { MercadoPagoLogo } from '@/components/brand/MercadoPagoLogo'

type BrandLogo = React.ComponentType<{ className?: string }>

export type DueCharge = {
  /** Se envía al servidor para que no cobre otra cuota distinta de la que se mostró. */
  paymentId: string | null
  concept: string
  amount: number
  /** El alumno ya avisó este pago: solo puede reenviar el aviso, no pagarlo en línea. */
  inReview: boolean
}

interface PayNowModalProps {
  planName: string
  planPrice: number
  planCycle: string
  /** Cuota que se va a cobrar; null si no hay deuda (pago adelantado al precio del plan). */
  dueCharge?: DueCharge | null
  bankInfo?: {
    bank_name?: string
    account_type?: string
    account_number?: string
    account_holder?: string
    rut?: string
    email?: string
    whatsapp_phone?: string
  } | null
  /** null/undefined = club sin `payment_settings` guardado (mostrar todos). [] = ninguno. */
  enabledMethods?: string[] | null
  cashInstructions?: string
  flowCheckoutUrl?: string | null
  mercadopagoCheckoutUrl?: string | null
  onClose: () => void
}

const BILLING_LABEL: Record<string, string> = {
  monthly: 'mes', quarterly: 'trimestre', semiannual: 'semestre', annual: 'año', single: 'pago único',
}

const PAYMENT_METHODS: {
  id: string
  label: string
  icon: BrandLogo
  description: string
  logo?: BrandLogo
}[] = [
  { id: 'transfer',     label: 'Transferencia Bancaria', icon: Building2,   description: 'Transfiere y adjunta tu comprobante' },
  { id: 'cash',         label: 'Efectivo',               icon: Banknote,    description: 'Pago presencial en el club' },
  { id: 'webpay',       label: 'Webpay',                 icon: CreditCard,  description: 'Transbank — tarjeta de crédito/débito' },
  { id: 'mercadopago',  label: 'MercadoPago',            icon: Wallet,      description: 'Tarjeta o saldo MercadoPago', logo: MercadoPagoLogo },
  { id: 'flow',         label: 'Flow',                   icon: Smartphone,  description: 'Pago online con Flow.cl' },
  { id: 'khipu',        label: 'Khipu',                  icon: Landmark,      description: 'Transferencia bancaria instantánea' },
]

/** Fila de los datos bancarios con botón para copiar el valor. */
function BankDetailRow({ label, value, copyValue = value }: { label: string; value: string; copyValue?: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    if (!(await copyText(copyValue))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 break-words text-right font-bold text-foreground">{value}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? `${label} copiado` : `Copiar ${label}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-4 w-4" />}
        </button>
      </span>
    </div>
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    toast.error('No se pudo copiar. Mantén presionado el texto para copiarlo.')
    return false
  }
}

type Step = 'method' | 'transfer_details' | 'done' | 'waiting'

export function PayNowModal({ planName, planPrice, planCycle, dueCharge: currentCharge, bankInfo, enabledMethods, cashInstructions, flowCheckoutUrl, mercadopagoCheckoutUrl, onClose }: PayNowModalProps) {
  // Al enviar, la página se refresca y `currentCharge` pasa a ser la cuota siguiente: la confirmación
  // debe seguir mostrando la que se acaba de pagar.
  const [sentCharge, setSentCharge] = useState<{ charge: DueCharge | null } | null>(null)
  const dueCharge = sentCharge ? sentCharge.charge : (currentCharge ?? null)
  const inReview = dueCharge?.inReview ?? false
  const visibleMethods = PAYMENT_METHODS.filter(
    (m) => (!enabledMethods || enabledMethods.includes(m.id)) && (!inReview || isOfflinePaymentMethod(m.id)),
  )
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [step, setStep] = useState<Step>('method')
  const [selectedMethod, setSelectedMethod] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [transferDelivery, setTransferDelivery] = useState<'upload' | 'whatsapp'>('upload')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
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

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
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
    const isTransfer = selectedMethod === 'transfer'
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
            throw new Error('No se pudo generar el checkout de Flow.')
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
          if (!mp?.initPoint) throw new Error('No se pudo generar el checkout de MercadoPago.')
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
      toast.error(err instanceof Error ? err.message : 'Error al procesar el pago')
    } finally {
      // No reactivar la UI si ya iniciamos la navegación a la pasarela.
      if (mountedRef.current && !redirectingRef.current) setLoading(false)
    }
  }

  function handleFinish() {
    startTransition(() => { router.refresh() })
    onClose()
  }

  // ── Backdrop click
  function onBackdropClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose()
  }

  // El servidor cobra la cuota pendiente más antigua por su propio monto (puede tener descuento), no
  // el precio del plan. Aquí se muestra ese mismo monto para que el alumno no transfiera otro.
  const amount = dueCharge?.amount ?? planPrice
  const amountLabel = `$${amount.toLocaleString('es-CL')}`
  const chargeLabel = dueCharge
    ? `${dueCharge.concept} · ${amountLabel}`
    : `${planName} · ${amountLabel} / ${BILLING_LABEL[planCycle] ?? planCycle}`

  const bankRows = [
    { label: 'Banco', value: bankInfo?.bank_name },
    { label: 'Tipo', value: bankInfo?.account_type },
    { label: 'N° Cuenta', value: bankInfo?.account_number },
    { label: 'Titular', value: bankInfo?.account_holder },
    { label: 'RUT', value: bankInfo?.rut },
    { label: 'Email', value: bankInfo?.email },
  ].flatMap(({ label, value }) => (value?.trim() ? [{ label, value: value.trim() }] : []))

  async function handleCopyAll() {
    const text = [...bankRows, { label: 'Monto', value: amountLabel }]
      .map(({ label, value }) => `${label}: ${value}`)
      .join('\n')
    if (await copyText(text)) toast.success('Datos copiados')
  }

  const waPhone = bankInfo?.whatsapp_phone?.trim()
  const waLink =
    selectedMethod === 'transfer' && waPhone
      ? buildWhatsAppTransferLink(
          waPhone,
          `Hola, envío comprobante de transferencia.\n\nPlan: ${planName}${dueCharge ? `\nCuota: ${dueCharge.concept}` : ''}\nMonto: ${amountLabel}`
        )
      : null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onBackdropClick}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-lg bg-popover text-popover-foreground border border-border rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-xl font-black uppercase tracking-tight text-foreground flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-primary" />
              Pagar Cuota
            </h2>
            <p className="text-xs text-muted-foreground mt-1 font-medium">
              {chargeLabel}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
            className="w-9 h-9 shrink-0 rounded-xl bg-muted hover:bg-muted/70 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">

          {/* ── STEP: method selection */}
          {step === 'method' && (
            <>
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
                  Selecciona tu método de pago
                </p>
                {inReview && (
                  <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-foreground">
                    Ya avisaste este pago y el club lo está revisando. Puedes reenviar el aviso. Para pagarlo en línea, pide al club que anule el aviso anterior.
                  </p>
                )}
                {visibleMethods.length === 0 && !inReview && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-400 font-medium">
                    El club aún no ha configurado métodos de pago. Contacta al administrador.
                  </div>
                )}
                {visibleMethods.map((pm) => {
                  const Icon = pm.icon
                  const Logo = pm.logo
                  const isSelected = selectedMethod === pm.id
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setSelectedMethod(pm.id)}
                      className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left ${
                        isSelected
                          ? 'border-primary bg-primary/10 shadow-[0_0_15px_rgba(var(--primary),0.1)]'
                          : 'border-border bg-muted/40 hover:bg-muted'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        Logo ? 'bg-white' : isSelected ? 'bg-primary/20' : 'bg-muted'
                      }`}>
                        {Logo ? (
                          <Logo className="w-8 h-8" />
                        ) : (
                          <Icon className={`w-5 h-5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold ${isSelected ? 'text-foreground' : 'text-foreground/80'}`}>
                          {pm.label}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">{pm.description}</p>
                      </div>
                      {isSelected && <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />}
                    </button>
                  )
                })}
              </div>

              {/* Transfer: bank details + receipt */}
              {selectedMethod === 'transfer' && (
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400">
                    Datos para transferencia
                  </p>
                  {bankRows.length > 0 ? (
                    <div>
                      {bankRows.map((row) => (
                        <BankDetailRow key={row.label} {...row} />
                      ))}
                      <BankDetailRow label="Monto" value={amountLabel} copyValue={String(amount)} />
                      <button
                        type="button"
                        onClick={handleCopyAll}
                        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background text-sm font-bold text-foreground transition-colors hover:bg-muted"
                      >
                        <Copy className="h-4 w-4" />
                        Copiar todos los datos
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Los datos bancarios no están configurados. Contacta al administrador.</p>
                  )}

                  {waLink && (
                    <div className="flex rounded-xl border border-border bg-muted/40 p-1 gap-1">
                      <button
                        type="button"
                        onClick={() => setTransferDelivery('upload')}
                        className={`flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
                          transferDelivery === 'upload'
                            ? 'bg-background text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Subir
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTransferDelivery('whatsapp')
                          setReceiptFile(null)
                          setReceiptPreview(null)
                        }}
                        className={`flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
                          transferDelivery === 'whatsapp'
                            ? 'bg-background text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>
                    </div>
                  )}

                  {transferDelivery === 'upload' && (
                    <div className="border-t border-border pt-4">
                      <p className="text-xs font-bold text-foreground/80 mb-3 flex items-center gap-2">
                        <Upload className="w-3.5 h-3.5" /> Adjuntar comprobante
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleFileChange}
                      />
                      {receiptPreview ? (
                        <div className="space-y-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={receiptPreview} alt="Comprobante" className="w-full max-h-40 object-contain rounded-xl border border-border" />
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span className="flex items-center gap-1 truncate">
                              <ImageIcon className="w-3 h-3 shrink-0" />
                              {receiptFile?.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="text-primary hover:underline font-bold shrink-0 ml-2"
                            >
                              Cambiar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full h-20 rounded-xl border-2 border-dashed border-border hover:border-primary/40 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground transition-all"
                        >
                          <Upload className="w-5 h-5" />
                          <span className="text-xs font-medium">Haz clic para adjuntar imagen</span>
                        </button>
                      )}
                    </div>
                  )}

                  {transferDelivery === 'whatsapp' && waLink && (
                    <div className="border-t border-border pt-4 space-y-3">
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Abre WhatsApp con el mensaje preparado, envía el comprobante y luego confirma abajo para registrar el pago en el club.
                      </p>
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 h-11 rounded-xl bg-green-600/20 border border-green-500/30 text-green-700 dark:text-green-400 font-bold text-xs uppercase tracking-widest hover:bg-green-600/30 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Abrir WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Cash: show admin instructions if configured */}
              {selectedMethod === 'cash' && (
                <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-5 space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-green-700 dark:text-green-400">
                    Instrucciones de pago en efectivo
                  </p>
                  <p className="text-sm text-foreground/80 font-medium">
                    {cashInstructions?.trim()
                      ? cashInstructions
                      : 'Acércate al club para realizar el pago en efectivo. El administrador registrará el pago.'}
                  </p>
                </div>
              )}

              {/* Other methods: info notice (solo métodos que requieren validación manual del admin;
                  Flow/MercadoPago redirigen a la pasarela y se acreditan automáticamente). */}
              {selectedMethod && selectedMethod !== 'transfer' && selectedMethod !== 'flow' && selectedMethod !== 'mercadopago' && (
                <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 flex items-start gap-3">
                  <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                  <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">
                    Al confirmar, se registrará una solicitud de pago pendiente. El administrador del club validará el pago y actualizará tu estado.
                  </p>
                </div>
              )}

              {/* CTA */}
              <button
                type="button"
                onClick={handleConfirm}
                disabled={
                  !selectedMethod ||
                  loading ||
                  visibleMethods.length === 0 ||
                  (selectedMethod === 'transfer' &&
                    transferDelivery === 'upload' &&
                    !receiptFile) ||
                  (selectedMethod === 'transfer' && transferDelivery === 'whatsapp' && !waLink)
                }
                className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 hover:bg-primary/90 hover:scale-[1.01] transition-all shadow-[0_0_20px_rgba(var(--primary),0.25)] disabled:opacity-40 disabled:hover:scale-100 disabled:shadow-none"
              >
                {redirecting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Redirigiendo a {selectedMethod === 'flow' ? 'Flow' : 'MercadoPago'}…</>
                ) : loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Procesando...</>
                ) : (
                  <>{selectedMethod === 'transfer' ? 'Enviar Comprobante' : 'Confirmar Pago'} <ChevronRight className="w-4 h-4" /></>
                )}
              </button>
            </>
          )}

          {/* ── STEP: waiting (transfer pending) */}
          {step === 'waiting' && (
            <div className="text-center space-y-6 py-4">
              <div className="w-20 h-20 rounded-full mx-auto flex items-center justify-center bg-amber-500/15 border border-amber-500/20">
                <Clock className="w-10 h-10 text-amber-700 dark:text-amber-400" />
              </div>
              <div>
                <h3 className="text-xl font-black text-foreground">Comprobante Enviado</h3>
                <p className="text-sm text-muted-foreground mt-2">
                  Tu comprobante fue enviado al equipo del club. El pago se registrará como <strong className="text-amber-700 dark:text-amber-400">Pendiente</strong> hasta ser validado por un administrador.
                </p>
              </div>
              <button
                onClick={handleFinish}
                className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs hover:bg-primary/90 transition-all"
              >
                Entendido
              </button>
            </div>
          )}

          {/* ── STEP: done (instant—non-transfer) */}
          {step === 'done' && (
            <div className="text-center space-y-6 py-4">
              <div className="w-20 h-20 rounded-full mx-auto flex items-center justify-center bg-primary/15 border border-primary/20">
                <CheckCircle2 className="w-10 h-10 text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-black text-foreground">Solicitud Registrada</h3>
                <p className="text-sm text-muted-foreground mt-2">
                  Tu solicitud de pago quedó registrada como <strong className="text-primary">Pendiente</strong>. Un administrador la confirmará pronto.
                </p>
              </div>
              <button
                onClick={handleFinish}
                className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs hover:bg-primary/90 transition-all"
              >
                Ver mis Pagos
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
