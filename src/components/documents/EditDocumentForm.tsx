'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { assignDocumentAthlete, updateDocument } from '@/lib/actions/documents'
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUSES, type ClubDocument } from './documents'

/** Va dentro del diálogo de `DocumentActions`, que lo monta al abrir: así parte siempre con los datos al día. */
export function EditDocumentForm({ doc, athletes, athleteLabel, onDone }: {
  doc: ClubDocument
  athletes: { id: string; name: string }[]
  /** «Alumno», «Jugador»… */
  athleteLabel: string
  onDone: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    name: doc.name,
    athlete_id: doc.athletes?.id ?? '',
    category: doc.category,
    status: doc.status,
    expiry_date: doc.expiry_date ?? '',
    notes: doc.notes ?? '',
  })
  // De quién es puede no venir en la lista (dado de baja, por ejemplo): sin esta opción, guardar
  // cualquier otro cambio lo dejaría sin dueño.
  const assigned = doc.athletes
  const people = assigned && !athletes.some((a) => a.id === assigned.id) ? [assigned, ...athletes] : athletes

  const set = (field: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [field]: value }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Escribe el nombre del documento'); return }
    setLoading(true)
    try {
      await updateDocument(doc.id, {
        name: form.name.trim(),
        category: form.category,
        status: form.status,
        expiry_date: form.expiry_date || null,
        notes: form.notes || null,
      })
      // De quién es se cambia con su propia acción.
      if (form.athlete_id !== (doc.athletes?.id ?? '')) await assignDocumentAthlete(doc.id, form.athlete_id || null)
      toast.success('Documento guardado')
      onDone()
    } catch {
      toast.error('No se pudo guardar el documento. Inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      <label className="grid content-start gap-1.5 sm:col-span-2">
        <span className="leading-none font-medium">Nombre</span>
        <input value={form.name} onChange={(e) => set('name', e.target.value)} className="field w-full" />
      </label>
      {people.length > 0 && (
        <label className="grid content-start gap-1.5 sm:col-span-2">
          <span className="leading-none font-medium">{athleteLabel}</span>
          <select value={form.athlete_id} onChange={(e) => set('athlete_id', e.target.value)} className="field w-full">
            <option value="">Es del club, sin {athleteLabel.toLowerCase()}</option>
            {people.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      )}
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Estado</span>
        <select value={form.status} onChange={(e) => set('status', e.target.value)} className="field w-full">
          {DOCUMENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Vence el (opcional)</span>
        <input type="date" value={form.expiry_date} onChange={(e) => set('expiry_date', e.target.value)} className="field w-full" />
      </label>
      <label className="grid content-start gap-1.5 sm:col-span-2">
        <span className="leading-none font-medium">Categoría</span>
        <select value={form.category} onChange={(e) => set('category', e.target.value)} className="field w-full">
          {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <label className="grid content-start gap-1.5 sm:col-span-2">
        <span className="leading-none font-medium">Notas (opcional)</span>
        <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} className="field field-area w-full resize-none" />
      </label>
      <DialogFooter className="mt-1 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}
