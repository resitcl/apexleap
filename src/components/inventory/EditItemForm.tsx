'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { updateInventoryItem } from '@/lib/actions/inventory'
import { ITEM_CATEGORIES, ITEM_CONDITIONS, type InventoryItem } from './items'

/** Va dentro del diálogo de `ItemActions`, que lo monta al abrir: así parte siempre con los datos al día. */
export function EditItemForm({ item, athletes, onDone }: {
  item: InventoryItem
  athletes: { id: string; name: string }[]
  onDone: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    name: item.name,
    category: item.category,
    condition: item.condition,
    quantity: String(item.quantity),
    quantity_min: String(item.quantity_min),
    assigned_to: item.athletes?.id ?? '',
    serial_number: item.serial_number ?? '',
    description: item.description ?? '',
  })
  // Quien lo tiene puede no venir en la lista (dado de baja, por ejemplo): sin esta opción, guardar
  // cualquier otro cambio le quitaría el artículo.
  const assigned = item.athletes
  const people = assigned && !athletes.some((a) => a.id === assigned.id) ? [assigned, ...athletes] : athletes

  const set = (field: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [field]: value }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Escribe el nombre del artículo'); return }
    setLoading(true)
    try {
      await updateInventoryItem(item.id, {
        name: form.name.trim(),
        quantity: Number(form.quantity),
        quantity_min: Number(form.quantity_min),
        condition: form.condition as 'good' | 'fair' | 'poor' | 'broken',
        category: form.category as 'equipment' | 'uniform' | 'infrastructure' | 'other',
        assigned_to: form.assigned_to || null,
        description: form.description || null,
        serial_number: form.serial_number || null,
      })
      toast.success('Artículo guardado')
      onDone()
    } catch {
      toast.error('No se pudo guardar el artículo. Revisa los datos e inténtalo de nuevo.')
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
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Categoría</span>
        <select value={form.category} onChange={(e) => set('category', e.target.value)} className="field w-full">
          {ITEM_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Estado</span>
        <select value={form.condition} onChange={(e) => set('condition', e.target.value)} className="field w-full">
          {ITEM_CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Cantidad</span>
        <input type="number" min="0" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} className="field w-full" />
      </label>
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Avisar si quedan</span>
        <input type="number" min="0" value={form.quantity_min} onChange={(e) => set('quantity_min', e.target.value)} className="field w-full" />
      </label>
      {people.length > 0 && (
        <label className="grid content-start gap-1.5">
          <span className="leading-none font-medium">Asignado a</span>
          <select value={form.assigned_to} onChange={(e) => set('assigned_to', e.target.value)} className="field w-full">
            <option value="">Sin asignar</option>
            {people.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      )}
      <label className="grid content-start gap-1.5">
        <span className="leading-none font-medium">Número de serie (opcional)</span>
        <input value={form.serial_number} onChange={(e) => set('serial_number', e.target.value)} className="field w-full" />
      </label>
      <label className="grid content-start gap-1.5 sm:col-span-2">
        <span className="leading-none font-medium">Descripción (opcional)</span>
        <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={2} className="field field-area w-full resize-none" />
      </label>
      <DialogFooter className="mt-1 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onDone} disabled={loading}>Cancelar</Button>
        <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Guardar'}</Button>
      </DialogFooter>
    </form>
  )
}
