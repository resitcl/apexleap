'use client'

import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { deleteMessageTemplate, saveMessageTemplate, type MessageTemplate } from '@/lib/actions/communications'

/** Mensajes guardados: usar uno, borrar los que sobran o guardar el que se está escribiendo. */
export function TemplatesDialog({ templates, subject, body, onUse }: {
  templates: MessageTemplate[]
  subject: string
  body: string
  onUse: (template: MessageTemplate) => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<MessageTemplate | null>(null)
  const written = !!(subject.trim() || body.trim())

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Ponle un nombre a la plantilla'); return }
    setSaving(true)
    try {
      await saveMessageTemplate({ name: name.trim(), subject, body })
      setName('')
      toast.success('Plantilla guardada')
    } catch {
      toast.error('No se pudo guardar la plantilla. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Plantillas</Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Plantillas</DialogTitle>
          </DialogHeader>

          {templates.length > 0 ? (
            <ul className="overflow-hidden rounded-lg border">
              {templates.map((t) => (
                <li key={t.id} className="flex items-center gap-1 border-row pr-1.5 not-first:border-t">
                  <button
                    type="button"
                    onClick={() => { onUse(t); setOpen(false) }}
                    className="min-w-0 flex-1 px-3 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <span className="block truncate font-medium">{t.name}</span>
                    <span className="block truncate text-muted-foreground">{t.subject || 'Sin asunto'}</span>
                  </button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Eliminar la plantilla ${t.name}`} onClick={() => setDeleting(t)}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Todavía no tienes plantillas. Escribe un mensaje y guárdalo aquí para volver a usarlo.</p>
          )}

          {written && (
            <form onSubmit={handleSave} className="flex items-end gap-2 border-t pt-4">
              <label className="grid min-w-0 flex-1 gap-1.5">
                <span className="font-medium">Guardar el mensaje que estás escribiendo</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la plantilla" className="field w-full" />
              </label>
              <Button type="submit" variant="outline" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
            </form>
          )}

          <ConfirmDialog
            open={!!deleting}
            onClose={() => setDeleting(null)}
            title={`¿Eliminar la plantilla ${deleting?.name ?? ''}?`}
            description="Los mensajes que ya enviaste con ella no cambian. No se puede deshacer."
            action="Eliminar"
            destructive
            run={async () => { if (deleting) await deleteMessageTemplate(deleting.id) }}
            done="Plantilla eliminada"
            failed="No se pudo eliminar la plantilla. Inténtalo de nuevo."
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
