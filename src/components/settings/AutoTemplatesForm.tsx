'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RowList, rowClass } from '@/components/ui/page-kit'
import { Switch } from '@/components/ui/switch'
import { saveAutoTemplates } from '@/lib/actions/settings'
import {
  AUTO_TEMPLATE_DEFAULTS,
  AUTO_TEMPLATE_KEYS,
  AUTO_TEMPLATE_META,
  getAutoTemplate,
  type AutoTemplate,
  type AutoTemplateKey,
} from '@/lib/auto-templates'
import { TextField } from './fields'
import { SettingSwitch } from './SettingSwitch'
import { VariableTextarea } from '@/components/ui/variable-textarea'
import { errorText } from '@/lib/error-text'

type Templates = Record<AutoTemplateKey, AutoTemplate>

const EMAILS: Record<AutoTemplateKey, { label: string; when: string }> = {
  payment_confirmation: { label: 'Pago confirmado', when: 'Cuando se confirma un pago.' },
  payment_reminder: { label: 'Recordatorio de pago', when: '3 días antes del vencimiento y a los 1, 7 y 15 días de atraso.' },
  payment_failed: { label: 'Pago rechazado', when: 'Cuando Flow o Mercado Pago rechaza un pago.' },
  welcome: { label: 'Bienvenida', when: 'Al inscribir a alguien que tiene correo.' },
  membership_suspended: { label: 'Membresía suspendida', when: 'Al suspender a alguien: se pausan sus cobros.' },
  membership_cancelled: { label: 'Baja', when: 'Al dar de baja a alguien.' },
  membership_reactivated: { label: 'Membresía reactivada', when: 'Cuando alguien vuelve después de una suspensión.' },
  admin_payment_alert: { label: 'Aviso de pago a los administradores', when: 'Cuando alguien avisa un pago o paga en línea.' },
}

/** Nombre con que se muestra cada dato que se completa solo. */
const VARIABLES: Record<string, string> = {
  nombre: 'Nombre',
  club: 'Academia o club',
  plan: 'Plan',
  monto: 'Monto',
  fecha_vencimiento: 'Vencimiento',
  fecha: 'Fecha',
  metodo: 'Medio de pago',
  estado: 'Estado',
}

function toTemplates(saved?: Record<string, unknown> | null): Templates {
  const settings = { auto_templates: saved ?? {} }
  return Object.fromEntries(AUTO_TEMPLATE_KEYS.map((key) => [key, getAutoTemplate(settings, key)])) as Templates
}

export function AutoTemplatesForm({ defaultValues, remindersEnabled }: {
  /** Valor de clubs.settings.auto_templates (crudo). */
  defaultValues?: Record<string, unknown> | null
  /** El recordatorio tiene además un interruptor general, en Medios de pago. */
  remindersEnabled: boolean
}) {
  const [saved, setSaved] = useState(() => toTemplates(defaultValues))
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<AutoTemplateKey | null>(null)

  // Los correos se guardan todos juntos: mientras uno se guarda, los demás esperan.
  async function save(key: AutoTemplateKey, template: AutoTemplate, done: string): Promise<boolean> {
    const next = { ...saved, [key]: template }
    setSaved(next)
    setSaving(true)
    try {
      await saveAutoTemplates(next)
      toast.success(done)
      return true
    } catch (err) {
      setSaved(saved)
      toast.error(errorText(err, 'No se pudo guardar el correo. Inténtalo de nuevo.'))
      return false
    } finally {
      setSaving(false)
    }
  }

  return (
    <RowList>
      {AUTO_TEMPLATE_KEYS.map((key) => {
        const { label, when } = EMAILS[key]
        const template = saved[key]
        return (
          <li key={key} className={rowClass}>
            <div className="min-w-0 flex-1 basis-40">
              <h2 className="font-medium">{label}</h2>
              <p className="text-muted-foreground">{when}</p>
              {key === 'payment_reminder' && template.enabled && !remindersEnabled && (
                <p className="text-warning">
                  No está saliendo: activa los recordatorios en <Link href="/dashboard/settings?tab=payments" className="font-medium underline underline-offset-4">Medios de pago</Link>.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" aria-label={`Editar ${label}`} onClick={() => setEditing(key)}>Editar</Button>
              {/* La etiqueta agranda la zona que se puede tocar. */}
              <label className="flex h-11 items-center pl-2 md:h-8">
                <Switch
                  aria-label={`Enviar ${label}`}
                  checked={template.enabled}
                  disabled={saving}
                  onCheckedChange={(enabled) => save(key, { ...template, enabled }, enabled ? 'Correo activado' : 'Correo desactivado')}
                />
              </label>
            </div>
            <Dialog open={editing === key} onOpenChange={() => { if (!saving) setEditing(null) }}>
              {/* Un clic fuera no cierra: se perdería el texto escrito. */}
              <DialogContent onInteractOutside={(e) => e.preventDefault()} className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>{label}</DialogTitle>
                  <DialogDescription>El logo, el color y los datos del pago se agregan solos.</DialogDescription>
                </DialogHeader>
                <EmailForm
                  emailKey={key}
                  template={template}
                  saving={saving}
                  onClose={() => setEditing(null)}
                  onSave={async (edited) => { if (await save(key, edited, 'Correo guardado')) setEditing(null) }}
                />
              </DialogContent>
            </Dialog>
          </li>
        )
      })}
    </RowList>
  )
}

function EmailForm({ emailKey, template, saving, onSave, onClose }: {
  emailKey: AutoTemplateKey
  template: AutoTemplate
  saving: boolean
  onSave: (template: AutoTemplate) => void
  onClose: () => void
}) {
  const bodyId = useId()
  const [form, setForm] = useState(template)
  const { variables, hasDetailsCard } = AUTO_TEMPLATE_META[emailKey]
  const original = AUTO_TEMPLATE_DEFAULTS[emailKey]
  const set = (patch: Partial<AutoTemplate>) => setForm((v) => ({ ...v, ...patch }))

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(form) }} className="space-y-4">
      <TextField label="Asunto" value={form.subject} onChange={(subject) => set({ subject })} placeholder={original.subject} />

      <div className="space-y-1.5">
        <Label htmlFor={bodyId}>Mensaje</Label>
        <VariableTextarea
          id={bodyId}
          rows={8}
          value={form.body}
          onChange={(body) => set({ body })}
          placeholder={original.body}
          variables={Object.fromEntries(variables.map((v) => [v, VARIABLES[v] ?? v]))}
        />
        <p className="text-xs text-muted-foreground">La primera línea va como título. Deja una línea en blanco entre párrafos.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Texto del botón (opcional)" value={form.buttonText} onChange={(buttonText) => set({ buttonText })} />
        <TextField
          label="Enlace del botón (opcional)"
          inputMode="url"
          value={form.buttonUrl}
          onChange={(buttonUrl) => set({ buttonUrl })}
          placeholder="https://"
          hint="Sin enlace, el correo lleva su botón de siempre."
        />
      </div>

      {hasDetailsCard && (
        <SettingSwitch label="Mostrar el plan y el monto" checked={form.showDetails} onCheckedChange={(showDetails) => set({ showDetails })} />
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={saving}
          onClick={() => set({ subject: original.subject, body: original.body, buttonText: '', buttonUrl: '', showDetails: true })}
          className="sm:mr-auto"
        >
          Volver al texto original
        </Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}
