'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel, rowClass } from '@/components/ui/page-kit'
import { updatePaymentSettings } from '@/lib/actions/settings'
import { RadioField } from './fields'
import { PaymentMethodDialog } from './PaymentMethodDialog'
import { SettingSwitch } from './SettingSwitch'
import { SettingsBlock, useBlock } from './SettingsBlock'
import { METHODS, methodStatus, toPaymentSettings, type MethodId, type PaymentSettings } from './payment-methods'

const POLICIES = [
  { value: 'suspend', label: 'No acumular deuda', hint: 'Con una cuota vencida no se cobran más. Para volver, paga el mes actual.' },
  { value: 'accumulate', label: 'Acumular deuda', hint: 'Cada mes se suma una cuota, hasta que pague o se dé de baja.' },
] as const

/** Medios de pago del club y qué hacer con las cuotas impagas. Todo se guarda en un mismo registro. */
export function BankInfoForm({ defaultValues }: { defaultValues?: Partial<PaymentSettings> | null }) {
  const [saved, setSaved] = useState(() => toPaymentSettings(defaultValues))
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<MethodId | null>(null)
  const billing = useBlock({ billing_policy: saved.billing_policy, reminders_enabled: saved.reminders_enabled })

  // Mientras una parte se guarda, las demás esperan: si no, la última borraría el cambio de la anterior.
  async function save(patch: Partial<PaymentSettings>) {
    const next = { ...saved, ...patch }
    setBusy(true)
    try {
      await updatePaymentSettings(next)
      setSaved(next)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Panel title="Medios de pago" flush>
        <ul>
          {METHODS.map((method) => {
            const status = methodStatus(method.id, saved)
            const { bank_name, account_type, account_number } = saved.bank_info
            const showsAccount = method.id === 'transfer' && status.label === 'Activo'
            return (
              <li key={method.id} className={`${rowClass} border-t`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="font-medium">{method.label}</h3>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </div>
                  <p className="break-words text-muted-foreground">
                    {showsAccount ? [bank_name, account_type, account_number].filter(Boolean).join(' · ') : method.description}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" aria-label={`Configurar ${method.label}`} onClick={() => setEditing(method.id)}>Configurar</Button>
                <PaymentMethodDialog method={method} settings={saved} busy={busy} open={editing === method.id} onClose={() => setEditing(null)} onSave={save} />
              </li>
            )
          })}
        </ul>
      </Panel>

      <SettingsBlock title="Cuotas impagas" block={billing} busy={busy} save={() => save(billing.values)} done="Cambios guardados">
        <RadioField
          label="Si alguien deja de pagar"
          options={POLICIES}
          value={billing.values.billing_policy}
          onChange={(billing_policy) => billing.set({ billing_policy })}
        />
        <p className="text-muted-foreground">En los dos casos queda sin acceso hasta ponerse al día.</p>
        <SettingSwitch
          label="Recordatorios por correo"
          description="Salen 3 días antes del vencimiento y a los 1, 7 y 15 días de atraso. El texto se cambia en Correos."
          checked={billing.values.reminders_enabled}
          onCheckedChange={(reminders_enabled) => billing.set({ reminders_enabled })}
        />
      </SettingsBlock>
    </>
  )
}
