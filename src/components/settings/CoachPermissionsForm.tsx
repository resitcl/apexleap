'use client'

import { updateCoachPermissions } from '@/lib/actions/settings'
import type { CoachCapability, CoachPermissions } from '@/lib/actions/club-context'
import { SettingSwitch } from './SettingSwitch'
import { SettingsBlock, useBlock } from './SettingsBlock'

const CAPABILITIES: { key: CoachCapability; label: string; description: string }[] = [
  { key: 'finances', label: 'Cobros y finanzas', description: 'Pagos, suscripciones, planes, gastos y proveedores.' },
  { key: 'rules', label: 'Reglas', description: 'Crear, editar y activar las reglas del club.' },
  { key: 'club_config', label: 'Datos del club', description: 'Datos generales, marca y página web.' },
  { key: 'team', label: 'Equipo', description: 'Invitar personas y quitarlas del club.' },
]

export function CoachPermissionsForm({ initial }: { initial: CoachPermissions }) {
  const block = useBlock(initial)

  return (
    <SettingsBlock
      title="Permisos de los entrenadores"
      description="Los administradores siempre tienen acceso a todo. Elige qué más pueden hacer los entrenadores."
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
