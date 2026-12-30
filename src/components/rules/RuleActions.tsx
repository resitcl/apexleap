'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Pencil, UserRoundCheck } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { errorText } from '@/lib/error-text'
import { RowMenu } from '@/components/ui/row-menu'
import { toggleRule } from '@/lib/actions/rules'
import { RuleExceptionDialog } from './RuleExceptionDialog'
import { RuleFormDialog, type EditableRule } from './RuleForm'

/** El interruptor de una regla y, en «…», editarla o dejar a alguien fuera de ella. */
export function RuleActions({ rule, athleteLabel, today }: {
  rule: EditableRule & { is_active: boolean }
  athleteLabel: string
  today: string
}) {
  const [active, setActive] = useState(rule.is_active)
  const [saving, setSaving] = useState(false)
  const [dialog, setDialog] = useState<'edit' | 'exception' | null>(null)
  const close = () => setDialog(null)

  async function toggle(next: boolean) {
    setActive(next)
    setSaving(true)
    try {
      await toggleRule(rule.id, next)
      toast.success(next ? 'Regla activada' : 'Regla desactivada')
    } catch (err) {
      setActive(!next)
      toast.error(errorText(err, 'No se pudo cambiar la regla. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-1">
      {/* La etiqueta agranda la zona que se puede tocar. */}
      <label className="flex h-11 items-center px-2 md:h-8">
        <Switch checked={active} onCheckedChange={toggle} disabled={saving} aria-label={`Regla activa: ${rule.name}`} />
      </label>
      <RowMenu
        label={`Más acciones de ${rule.name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: 'Crear excepción', icon: UserRoundCheck, onSelect: () => setDialog('exception') },
        ]}
      />
      <RuleFormDialog rule={rule} open={dialog === 'edit'} onClose={close} />
      <RuleExceptionDialog
        ruleId={rule.id}
        ruleName={rule.name}
        athleteLabel={athleteLabel}
        today={today}
        open={dialog === 'exception'}
        onClose={close}
      />
    </div>
  )
}
