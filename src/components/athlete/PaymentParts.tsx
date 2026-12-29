'use client'

import { useId, useRef, useState, type ChangeEvent, type ComponentType, type ReactNode } from 'react'
import { Banknote, Building2, Check, Copy, CreditCard, Landmark, MessageCircle, Smartphone, Upload, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { MercadoPagoLogo } from '@/components/brand/MercadoPagoLogo'
import { Button } from '@/components/ui/button'
import type { OnboardingData } from '@/lib/athlete-enrollment-shared'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Lo que comparten la inscripción y el pago de una cuota: elegir el medio y avisar una transferencia. */

type Icon = ComponentType<{ className?: string }>

export type PaymentMethod = { id: string; label: string; description: string; icon: Icon; logo?: Icon }

export const PAYMENT_METHODS: PaymentMethod[] = [
  { id: 'transfer', label: 'Transferencia bancaria', icon: Building2, description: 'Transfiere y adjunta tu comprobante' },
  { id: 'cash', label: 'Efectivo', icon: Banknote, description: 'Pago presencial en el club' },
  { id: 'webpay', label: 'Webpay', icon: CreditCard, description: 'Transbank, tarjeta de crédito o débito' },
  { id: 'mercadopago', label: 'Mercado Pago', icon: Wallet, description: 'Tarjeta o saldo Mercado Pago', logo: MercadoPagoLogo },
  { id: 'flow', label: 'Flow', icon: Smartphone, description: 'Pago online con Flow.cl' },
  { id: 'khipu', label: 'Khipu', icon: Landmark, description: 'Transferencia bancaria instantánea' },
]

export type BankInfo = OnboardingData['bankInfo']
export type TransferDelivery = 'upload' | 'whatsapp'

/** Caja que se marca entera al tocarla. Va en un `label` con su `input` adentro. */
export const optionClass =
  'relative cursor-pointer rounded-xl border bg-card p-4 transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-primary-soft has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50'

/** Marca de la opción elegida: un punto dentro del círculo, como en cualquier lista de una sola respuesta. */
export function OptionDot({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border', checked ? 'border-primary bg-primary' : 'border-input bg-background')}
    >
      {checked && <span className="size-2 rounded-full bg-primary-foreground" />}
    </span>
  )
}

export function PaymentMethodPicker({ legend, methods, value, onChange, children }: {
  legend: string
  methods: PaymentMethod[]
  value: string | null
  onChange: (id: string) => void
  /** Avisos que van antes de las opciones. */
  children?: ReactNode
}) {
  const name = useId()
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-medium">{legend}</legend>
      {children}
      {methods.map(({ id, label, description, icon: MethodIcon, logo: Logo }) => (
        <label key={id} className={cn(optionClass, 'flex items-center gap-3 py-3')}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
          <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', Logo ? 'bg-white' : 'bg-muted text-muted-foreground')}>
            {Logo ? <Logo className="size-8" /> : <MethodIcon className="size-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{label}</span>
            <span className="block text-muted-foreground">{description}</span>
          </span>
          <OptionDot checked={value === id} />
        </label>
      ))}
    </fieldset>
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

/** Fila de los datos bancarios con botón para copiar el valor. */
function BankDetailRow({ label, value, copyValue = value }: { label: string; value: string; copyValue?: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    if (!(await copyText(copyValue))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex items-center gap-1">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="ml-2 min-w-0 flex-1 text-right font-medium break-words tabular-nums">{value}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleCopy}
        aria-label={copied ? `${label} copiado` : `Copiar ${label}`}
        className="-mr-2 text-muted-foreground"
      >
        {copied ? <Check className="text-success" /> : <Copy />}
      </Button>
    </div>
  )
}

/** Cuenta del club y cómo mandar el comprobante: con una imagen o por WhatsApp, si el club dejó su número. */
export function TransferPanel({ bankInfo, amount, waLink, delivery, onDeliveryChange, receipt, onFileChange, uploadHint }: {
  bankInfo?: BankInfo
  amount: number
  waLink: string | null
  delivery: TransferDelivery
  onDeliveryChange: (delivery: TransferDelivery) => void
  receipt: { preview: string; name?: string } | null
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void
  uploadHint?: string
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pickFile = () => fileInputRef.current?.click()

  const rows = [
    { label: 'Banco', value: bankInfo?.bank_name },
    { label: 'Tipo', value: bankInfo?.account_type },
    { label: 'N° cuenta', value: bankInfo?.account_number },
    { label: 'Titular', value: bankInfo?.account_holder },
    { label: 'RUT', value: bankInfo?.rut },
    { label: 'Email', value: bankInfo?.email },
  ].flatMap(({ label, value }) => (value?.trim() ? [{ label, value: value.trim() }] : []))

  async function handleCopyAll() {
    const text = [...rows, { label: 'Monto', value: formatMoney(amount) }]
      .map(({ label, value }) => `${label}: ${value}`)
      .join('\n')
    if (await copyText(text)) toast.success('Datos copiados')
  }

  const deliveries = [
    { id: 'upload', label: 'Subir', icon: Upload },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  ] as const

  return (
    <div className="space-y-4 rounded-xl border p-4">
      <div>
        <h3 className="mb-1 font-semibold">Datos para transferencia</h3>
        {rows.length > 0 ? (
          <>
            {rows.map((row) => <BankDetailRow key={row.label} {...row} />)}
            <BankDetailRow label="Monto" value={formatMoney(amount)} copyValue={String(amount)} />
            <Button type="button" variant="outline" onClick={handleCopyAll} className="mt-3 w-full">
              <Copy /> Copiar todos los datos
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground">Los datos bancarios no están configurados. Contacta al administrador.</p>
        )}
      </div>

      {waLink && (
        <div role="group" aria-label="Cómo enviar el comprobante" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {deliveries.map(({ id, label, icon: DeliveryIcon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={delivery === id}
              onClick={() => onDeliveryChange(id)}
              className={cn(
                'flex h-9 items-center justify-center gap-2 rounded-md px-3 font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
                delivery === id ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <DeliveryIcon aria-hidden className="size-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      {delivery === 'upload' && (
        <div>
          <p className="font-medium">Adjuntar comprobante</p>
          {uploadHint && <p className="mt-0.5 text-muted-foreground">{uploadHint}</p>}
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />
          {receipt ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={receipt.preview} alt="Comprobante" className="mt-2 max-h-48 w-full rounded-lg border bg-muted object-contain" />
              <div className="mt-1 flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{receipt.name}</span>
                <Button type="button" variant="ghost" size="sm" onClick={pickFile} className="max-md:h-11">Cambiar</Button>
              </div>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={pickFile}
              className="mt-2 h-auto min-h-20 w-full flex-col border-dashed py-4 font-normal text-muted-foreground"
            >
              <Upload className="size-5" />
              Haz clic para adjuntar imagen
            </Button>
          )}
        </div>
      )}

      {delivery === 'whatsapp' && waLink && (
        <div className="space-y-3">
          <p className="text-muted-foreground">
            Abre WhatsApp con el mensaje preparado, envía el comprobante y luego confirma abajo para registrar el pago en el club.
          </p>
          <Button asChild variant="outline" className="w-full">
            <a href={waLink} target="_blank" rel="noopener noreferrer"><MessageCircle /> Abrir WhatsApp</a>
          </Button>
        </div>
      )}
    </div>
  )
}
