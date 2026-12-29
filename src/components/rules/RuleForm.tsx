'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { errorText } from '@/lib/error-text'
import { createRule, updateRule, type RuleInput } from '@/lib/actions/rules'
import { RULE_ACTIONS, RULE_SEVERITIES, RULE_TYPES } from './rule-text'

export type EditableRule = Pick<RuleInput, 'name' | 'type' | 'action' | 'severity'> & { id: string; description: string | null }

/** Crear una regla o, si recibe una, editarla. Editar no cambia su condición. */
export function RuleFormDialog({ rule, open, onClose }: { rule?: EditableRule; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{rule ? 'Editar regla' : 'Nueva regla'}</DialogTitle>
        </DialogHeader>
        <RuleFields rule={rule} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function RuleFields({ rule, onClose }: { rule?: EditableRule; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: rule?.name ?? '',
    description: rule?.description ?? '',
    type: rule?.type ?? 'financial',
    action: rule?.action ?? 'block',
    severity: rule?.severity ?? 'medium',
  })

  const select = (key: 'type' | 'action' | 'severity', label: string, options: readonly { id: string; label: string }[]) => (
    <div className="space-y-1.5">
      <Label htmlFor={`rule-${key}`}>{label}</Label>
      <select
        id={`rule-${key}`}
        value={form[key]}
        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
        className="field w-full"
      >
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (rule) await updateRule(rule.id, form)
      else await createRule({ ...form, description: form.description || undefined, trigger_condition: {}, is_active: true })
      toast.success(rule ? 'Regla guardada' : 'Regla creada')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar la regla. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="rule-name">Nombre</Label>
        <Input
          id="rule-name"
          required
          minLength={2}
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          placeholder="Ej.: Bloqueo por 2 meses de deuda"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rule-description">Qué hace y cuándo</Label>
        <textarea
          id="rule-description"
          rows={2}
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          placeholder="Ej.: Bloquea el acceso a quien debe 2 cuotas o más"
          className="field field-area w-full"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {select('type', 'Se basa en', RULE_TYPES)}
        {select('action', 'Acción', RULE_ACTIONS)}
        {select('severity', 'Importancia', RULE_SEVERITIES)}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : rule ? 'Guardar cambios' : 'Crear regla'}</Button>
      </DialogFooter>
    </form>
  )
}

export function NewRuleButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Nueva regla</Button>
      <RuleFormDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}
