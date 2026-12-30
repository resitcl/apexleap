'use client'

import { updateCoachPermissions } from '@/lib/actions/settings'
import type { CoachCapability, CoachPermissions } from '@/lib/actions/club-context'
import { SettingSwitch } from './SettingSwitch'
import { SettingsBlock, useBlock } from './SettingsBlock'

const CAPABILITIES: { key: CoachCapability; label: string; description: string }[] = [
  { key: 'finances', label: 'Cobros y finanzas', description: 'Pagos, suscripciones, planes, gastos y proveedores.' },
  { key: 'rules', label: 'Reglas', description: 'Crear, editar y activar las reglas.' },
  { key: 'club_config', label: 'Datos generales', description: 'Nombre, contacto, marca y página web.' },
  { key: 'team', label: 'Equipo', description: 'Invitar personas y quitarlas.' },
]

export function CoachPermissionsForm({ initial, coaches }: { initial: CoachPermissions; coaches: string }) {
  const block = useBlock(initial)

  return (
    <SettingsBlock
      title={`Permisos de ${coaches}`}
      description="Ya ven clases, asistencia y fichas. Elige qué más pueden hacer."
      block={block}
      save={() => updateCoachPermissions(block.values)}
      done="Permisos guardados"
    >
      {CAPABILITIES.map(({ key, label, description }) => (
        <SettingSwitch
          key={key}
          label={label}
          description={description}
          checked={block.values[key]}
          onCheckedChange={(allowed) => block.set({ [key]: allowed })}
        />
      ))}
    </SettingsBlock>
  )
}
