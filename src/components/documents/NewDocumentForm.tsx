'use client'

import { useState, type FormEvent } from 'react'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createDocument } from '@/lib/actions/documents'
import { DOCUMENT_CATEGORIES } from './documents'

const EMPTY = { name: '', category: 'medical', athlete_id: '', file_url: '', expiry_date: '', notes: '' }

export function NewDocumentForm({ athletes, athleteLabel }: {
  athletes: { id: string; name: string }[]
  /** «Alumno», «Jugador»… */
  athleteLabel: string
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(EMPTY)

  const set = (field: keyof typeof EMPTY, value: string) => setForm((prev) => ({ ...prev, [field]: value }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name) { toast.error('Escribe el nombre del documento'); return }
    setLoading(true)
    try {
      await createDocument({
        name: form.name,
        category: form.category as 'medical' | 'authorization' | 'institutional' | 'other',
        athlete_id: form.athlete_id || null,
        file_url: form.file_url || null,
        expiry_date: form.expiry_date || null,
        notes: form.notes || null,
        status: 'pending',
      })
      toast.success('Documento guardado')
      setOpen(false)
      setForm(EMPTY)
    } catch {
      toast.error('No se pudo guardar el documento. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Upload />
        Subir documento
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Subir documento</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Nombre</span>
              <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej.: certificado médico 2027" className="field w-full" />
            </label>
            {athletes.length > 0 && (
              <label className="grid content-start gap-1.5 sm:col-span-2">
                <span className="leading-none font-medium">{athleteLabel}</span>
                <select value={form.athlete_id} onChange={(e) => set('athlete_id', e.target.value)} className="field w-full">
                  <option value="">Es del club, sin {athleteLabel.toLowerCase()}</option>
                  {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            )}
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Enlace al archivo (opcional)</span>
              <input type="url" value={form.file_url} onChange={(e) => set('file_url', e.target.value)} placeholder="https://" className="field w-full" />
              <span className="text-xs text-muted-foreground">De Google Drive, Dropbox u otro servicio.</span>
            </label>
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Categoría</span>
              <select value={form.category} onChange={(e) => set('category', e.target.value)} className="field w-full">
                {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Vence el (opcional)</span>
              <input type="date" value={form.expiry_date} onChange={(e) => set('expiry_date', e.target.value)} className="field w-full" />
            </label>
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Notas (opcional)</span>
              <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} className="field field-area w-full resize-none" />
            </label>
            <DialogFooter className="mt-1 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
              <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Guardar'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
