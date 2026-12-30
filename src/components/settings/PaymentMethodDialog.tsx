'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Callout } from '@/components/ui/page-kit'
import { SelectField, TextAreaField, TextField } from './fields'
import { SettingSwitch } from './SettingSwitch'
import { errorText } from '@/lib/error-text'
import { GATEWAYS, isMethodOn, isTestMode, switchMethod, type Gateway, type GatewayId, type MethodId, type PaymentSettings } from './payment-methods'

const BANKS = [
  'Banco de Chile', 'Banco Estado', 'Banco Santander', 'BCI', 'Banco Itaú',
  'Scotiabank', 'Banco BICE', 'Banco Security', 'Banco Falabella',
  'Banco Ripley', 'Banco Consorcio', 'Coopeuch', 'Caja Los Andes',
  'Mercado Pago', 'Tenpo', 'MACH', 'Tapp Caja Los Andes', 'Otro',
].map((bank) => ({ value: bank, label: bank }))

const ACCOUNT_TYPES = [
  { value: 'Cuenta Corriente', label: 'Cuenta corriente' },
  { value: 'Cuenta Vista', label: 'Cuenta vista' },
  { value: 'Cuenta de Ahorro', label: 'Cuenta de ahorro' },
  { value: 'Cuenta RUT', label: 'Cuenta RUT' },
]

type FormProps = {
  method: { id: MethodId; label: string }
  settings: PaymentSettings
  /** Se está guardando esto u otra parte de los mismos datos. */
  busy: boolean
  onClose: () => void
  /** Recibe solo lo que cambió: lo demás puede haberse guardado mientras tanto. */
  onSave: (patch: Partial<PaymentSettings>) => Promise<void>
}

export function PaymentMethodDialog({ open, ...props }: FormProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={() => { if (!props.busy) props.onClose() }}>
      {/* Un clic fuera no cierra: se perderían las claves escritas. */}
      <DialogContent aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{props.method.label}</DialogTitle>
        </DialogHeader>
        <MethodForm {...props} />
      </DialogContent>
    </Dialog>
  )
}

function MethodForm({ method: { id, label }, settings, busy, onClose, onSave }: FormProps) {
  const [patch, setPatch] = useState<Partial<PaymentSettings>>({})
  const change = (part: Partial<PaymentSettings>) => setPatch((p) => ({ ...p, ...part }))
  const draft = { ...settings, ...patch }
  const connected = id === 'transfer' || id === 'cash' || GATEWAYS[id].connected

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await onSave(patch)
      toast.success('Medio de pago guardado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar el medio de pago. Inténtalo de nuevo.'))
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!connected && (
        <Callout tone="info">Todavía no se puede cobrar con {label} desde la app: aunque lo actives, no se ofrece al pagar. Sus claves quedan guardadas.</Callout>
      )}
      <SettingSwitch
        label="Ofrecer este medio"
        description={connected ? 'Aparece al pagar en el portal.' : undefined}
        checked={isMethodOn(id, draft)}
        onCheckedChange={(on) => change(switchMethod(id, draft, on))}
      />

      {id === 'transfer' ? (
        <BankFields bank={draft.bank_info} onChange={(bank_info) => change({ bank_info })} />
      ) : id === 'cash' ? (
        <TextAreaField
          label="Instrucciones"
          value={draft.cash_instructions}
          onChange={(cash_instructions) => change({ cash_instructions })}
          placeholder="Ej.: Paga en recepción antes de la clase, de lunes a viernes de 9:00 a 20:00."
          hint="Se muestran al elegir este medio y en los recordatorios de pago."
        />
      ) : (
        <GatewayFields id={id} gateway={draft[id]} onChange={(gateway) => change({ [id]: gateway })} />
      )}

      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}

function BankFields({ bank, onChange }: { bank: PaymentSettings['bank_info']; onChange: (bank: PaymentSettings['bank_info']) => void }) {
  const set = (patch: Partial<PaymentSettings['bank_info']>) => onChange({ ...bank, ...patch })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField label="Banco" empty="Elige un banco" options={BANKS} value={bank.bank_name} onChange={(bank_name) => set({ bank_name })} />
      <SelectField label="Tipo de cuenta" empty="Elige un tipo" options={ACCOUNT_TYPES} value={bank.account_type} onChange={(account_type) => set({ account_type })} />
      <TextField label="Número de cuenta" value={bank.account_number} onChange={(account_number) => set({ account_number })} hint="Sin él, la transferencia no se ofrece." />
      <TextField label="RUT" value={bank.rut} onChange={(rut) => set({ rut })} placeholder="12.345.678-9" />
      <TextField label="Titular" value={bank.account_holder} onChange={(account_holder) => set({ account_holder })} className="sm:col-span-2" />
      <TextField
        label="Correo (opcional)"
        type="email"
        value={bank.email}
        onChange={(email) => set({ email })}
        placeholder="pagos@ejemplo.cl"
        hint="Para los comprobantes. También llegan aquí las respuestas a los correos que envía la app."
        className="sm:col-span-2"
      />
      <TextField
        label="WhatsApp (opcional)"
        type="tel"
        value={bank.whatsapp_phone ?? ''}
        onChange={(whatsapp_phone) => set({ whatsapp_phone })}
        placeholder="+56 9 1234 5678"
        hint="Para que puedan enviar el comprobante por ahí, además de subirlo en la app."
        className="sm:col-span-2"
      />
    </div>
  )
}

function GatewayFields({ id, gateway, onChange }: { id: GatewayId; gateway: Gateway; onChange: (gateway: Gateway) => void }) {
  const [visible, setVisible] = useState(false)
  const { connected, keys } = GATEWAYS[id]

  return (
    <>
      {keys.map(({ key, label, secret }) => (
        <TextField
          key={key}
          label={label}
          type={secret && !visible ? 'password' : 'text'}
          autoComplete="off"
          spellCheck={false}
          value={gateway[key]}
          onChange={(value) => onChange({ ...gateway, [key]: value })}
          aside={secret && (
            <Button type="button" variant="outline" size="icon" aria-label={visible ? `Ocultar ${label}` : `Mostrar ${label}`} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff /> : <Eye />}
            </Button>
          )}
        />
      ))}
      {connected && (
        <TextField
          label="Enlace de pago (opcional)"
          inputMode="url"
          value={gateway.checkout_url ?? ''}
          onChange={(checkout_url) => onChange({ ...gateway, checkout_url })}
          placeholder="https://"
          hint="Se usa solo si las claves faltan o fallan. Lo que se paga por ahí no se registra solo en la app."
        />
      )}
      {id === 'mercadopago' ? (
        <p className={isTestMode(id, gateway) ? 'text-warning' : 'text-muted-foreground'}>
          {isTestMode(id, gateway)
            ? 'Estas claves son de prueba: los pagos no son reales.'
            : 'Las claves que empiezan con APP_USR- cobran de verdad; las que empiezan con TEST- son de prueba.'}
        </p>
      ) : (
        <SettingSwitch
          label="Modo de prueba"
          description="Los pagos no son reales. Apágalo para cobrar de verdad."
          checked={gateway.sandbox}
          onCheckedChange={(sandbox) => onChange({ ...gateway, sandbox })}
        />
      )}
    </>
  )
}
