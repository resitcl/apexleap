'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SettingSwitch } from '@/components/settings/SettingSwitch'
import { VariableTextarea } from '@/components/ui/variable-textarea'
import { errorText } from '@/lib/error-text'
import { createAgreementTemplate, updateAgreementTemplate, type AgreementTemplate } from '@/lib/actions/agreements'

/** Datos que el acuerdo puede incluir (los completa `buildDocumentVariables`). */
const VARIABLES = {
  athlete_name: 'Nombre',
  athlete_rut: 'RUT',
  athlete_email: 'Correo',
  club_name: 'Academia o club',
  club_address: 'Dirección',
  current_date: 'Fecha',
  current_year: 'Año',
}

const EXAMPLE = `ACUERDO DE TÉRMINOS Y CONDICIONES

Yo, {{athlete_name}}, RUT {{athlete_rut}}, declaro que:

1. ACEPTACIÓN DE TÉRMINOS
Acepto los términos y condiciones establecidos por {{club_name}} para la práctica deportiva en sus instalaciones.

2. RESPONSABILIDAD
Entiendo que la práctica deportiva conlleva riesgos inherentes y asumo la responsabilidad de mi participación.

3. NORMAS INTERNAS
Me comprometo a respetar las normas internas, incluyendo:
- Horarios de entrenamiento
- Uso adecuado de instalaciones
- Respeto hacia instructores y compañeros
- Pago puntual de cuotas

4. PAGOS
Acepto las condiciones de pago establecidas y entiendo que el incumplimiento puede resultar en la suspensión de mi membresía.

5. DATOS PERSONALES
Autorizo el uso de mis datos personales para fines administrativos de {{club_name}}.

Fecha: {{current_date}}

Al presionar «Acepto» declaro haber leído este documento y estar de acuerdo con su contenido.`

function AgreementFields({ agreement, onClose }: { agreement?: AgreementTemplate; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: agreement?.name ?? '',
    description: agreement?.description ?? '',
    content: agreement?.content ?? '',
    isActive: agreement?.is_active ?? true,
    isRequired: agreement?.is_required_for_enrollment ?? true,
    validMonths: agreement?.valid_months ? String(agreement.valid_months) : '',
  })

  const set = (patch: Partial<typeof form>) => setForm((p) => ({ ...p, ...patch }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Escribe el nombre del acuerdo'); return }
    if (!form.content.trim()) { toast.error('Escribe el texto del acuerdo'); return }

    const values = {
      name: form.name.trim(),
      content: form.content.trim(),
      is_required_for_enrollment: form.isRequired,
      valid_months: form.validMonths ? Number(form.validMonths) : null,
    }
    const description = form.description.trim()
    setSaving(true)
    try {
      if (agreement) await updateAgreementTemplate(agreement.id, { ...values, description: description || null, is_active: form.isActive })
      else await createAgreementTemplate({ ...values, description: description || undefined })
      toast.success(agreement ? 'Acuerdo guardado' : 'Acuerdo creado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar el acuerdo. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="agreement-name">Nombre</Label>
          <Input id="agreement-name" required value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej.: Reglamento interno" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agreement-description">Descripción (opcional)</Label>
          <Input id="agreement-description" value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <Label htmlFor="agreement-content">Texto</Label>
          {!form.content && (
            <Button type="button" variant="ghost" size="sm" onClick={() => set({ content: EXAMPLE })}>Usar texto de ejemplo</Button>
          )}
        </div>
        <VariableTextarea
          id="agreement-content"
          required
          rows={12}
          value={form.content}
          onChange={(content) => set({ content })}
          variables={VARIABLES}
        />
        {agreement && (
          <p className="text-xs text-muted-foreground">
            Si cambias el texto, queda como versión {agreement.version + 1}. A quienes ya lo aceptaron no se les vuelve a pedir.
          </p>
        )}
      </div>

      <div className="space-y-3 border-t pt-4">
        <SettingSwitch
          label="Obligatorio"
          description="Hay que aceptarlo antes de usar la app. Si lo apagas, no se le pide a nadie."
          checked={form.isRequired}
          onCheckedChange={(isRequired) => set({ isRequired })}
        />
        {agreement && (
          <SettingSwitch
            label="Activo"
            description="Apágalo para dejar de usarlo sin perder las aceptaciones."
            checked={form.isActive}
            onCheckedChange={(isActive) => set({ isActive })}
          />
        )}
        <div className="flex min-h-11 items-center gap-4">
          <label htmlFor="agreement-months" className="min-w-0 flex-1">
            <span className="block font-medium">Vigencia en meses</span>
            <span className="block text-muted-foreground">Al cumplirse, se vuelve a pedir. Vacío, no vence.</span>
          </label>
          <Input
            id="agreement-months"
            type="number"
            min={1}
            max={120}
            value={form.validMonths}
            onChange={(e) => set({ validMonths: e.target.value })}
            className="w-20"
          />
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : agreement ? 'Guardar cambios' : 'Crear acuerdo'}</Button>
      </DialogFooter>
    </form>
  )
}

function AgreementDialog({ agreement, open, onClose }: { agreement?: AgreementTemplate; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      {/* Un clic fuera no cierra: se perdería el texto escrito. */}
      <DialogContent aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()} className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{agreement ? 'Editar acuerdo' : 'Nuevo acuerdo'}</DialogTitle>
        </DialogHeader>
        <AgreementFields agreement={agreement} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

export function NewAgreementButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Nuevo acuerdo</Button>
      <AgreementDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function EditAgreementButton({ agreement }: { agreement: AgreementTemplate }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={`Editar ${agreement.name}`}>Editar</Button>
      <AgreementDialog agreement={agreement} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
