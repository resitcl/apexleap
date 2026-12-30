'use client'

import { SelectField, TextField } from '@/components/settings/fields'
import { SettingsBlock, useBlock } from '@/components/settings/SettingsBlock'
import { updateClubSaasSub } from '@/lib/actions/super-admin'
import { formatMoney } from '@/lib/format'
import { SAAS_STATUS_OPTIONS, saasUntil, type SaasPlan, type SaasSubscription } from '@/lib/saas'

/** El plan con que el club usa ApexLeap. Se registra a mano: aquí nada se cobra solo. */
export function SaasPlanForm({ clubId, plans, sub }: { clubId: string; plans: SaasPlan[]; sub: (SaasSubscription & { notes: string | null }) | null }) {
  const block = useBlock({
    planId: sub?.saas_plans?.id ?? '',
    status: sub?.status ?? 'trialing',
    cycle: sub?.billing_cycle ?? 'monthly',
    until: (sub && saasUntil(sub)) ?? '',
  })
  const { values, set } = block

  // Un plan que ya no se ofrece sigue siendo el de este club.
  const current = sub?.saas_plans
  const options = current && !plans.some((p) => p.id === current.id) ? [...plans, current] : plans
  const plan = options.find((p) => p.id === values.planId)
  const annual = values.cycle === 'annual'

  async function save() {
    if (!values.planId) throw new Error('Elige un plan para guardar.')
    await updateClubSaasSub(clubId, values)
  }

  return (
    <SettingsBlock title="Plan de ApexLeap" block={block} save={save} done="Plan guardado">
      <SelectField
        label="Plan"
        empty={values.planId ? undefined : 'Elige un plan'}
        options={options.map((p) => ({ value: p.id, label: p.name }))}
        value={values.planId}
        onChange={(planId) => set({ planId })}
        hint={plan && (annual ? `${formatMoney(plan.price_annual)} al año` : `${formatMoney(plan.price_monthly)} al mes`)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Cobro"
          options={[{ value: 'monthly', label: 'Mensual' }, { value: 'annual', label: 'Anual' }]}
          value={values.cycle}
          onChange={(cycle) => set({ cycle })}
        />
        <SelectField label="Estado" options={SAAS_STATUS_OPTIONS} value={values.status} onChange={(status) => set({ status })} />
      </div>
      <TextField
        label={values.status === 'trialing' ? 'La prueba termina el' : 'Pagado hasta el'}
        type="date"
        value={values.until}
        onChange={(until) => set({ until })}
        hint="Es solo un registro: al llegar la fecha no se cobra ni se bloquea nada."
      />
      {sub?.notes && <p className="text-muted-foreground">Nota del plan: {sub.notes}</p>}
    </SettingsBlock>
  )
}
