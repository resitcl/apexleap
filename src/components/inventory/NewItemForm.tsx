'use client'

import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createInventoryItem } from '@/lib/actions/inventory'
import { ITEM_CATEGORIES, ITEM_CONDITIONS } from './items'

const EMPTY = {
  name: '', category: 'equipment', condition: 'good', quantity: '1', quantity_min: '0',
  assigned_to: '', purchase_price: '', serial_number: '', notes: '',
}

export function NewItemForm({ athletes }: { athletes: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(EMPTY)

  const set = (field: keyof typeof EMPTY, value: string) => setForm((prev) => ({ ...prev, [field]: value }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name) { toast.error('Escribe el nombre del artículo'); return }
    setLoading(true)
    try {
      await createInventoryItem({
        name: form.name,
        category: form.category as 'equipment' | 'uniform' | 'infrastructure' | 'other',
        description: null,
        quantity: Number(form.quantity) || 1,
        quantity_min: Number(form.quantity_min) || 0,
        condition: form.condition as 'good' | 'fair' | 'poor' | 'broken',
        assigned_to: form.assigned_to || null,
        purchase_price: form.purchase_price ? Number(form.purchase_price) : null,
        serial_number: form.serial_number || null,
        notes: form.notes || null,
        is_active: true,
      })
      toast.success('Artículo agregado')
      setOpen(false)
      setForm(EMPTY)
    } catch {
      toast.error('No se pudo agregar el artículo. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus />
        Agregar artículo
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agregar artículo</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Nombre</span>
              <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej.: guantes de boxeo" className="field w-full" />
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
              <span className="text-xs text-muted-foreground">Esa cantidad o menos. Con 0 avisa solo cuando se acaba.</span>
            </label>
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Precio de compra por unidad (opcional)</span>
              <input type="number" min="0" value={form.purchase_price} onChange={(e) => set('purchase_price', e.target.value)} className="field w-full" />
            </label>
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Número de serie (opcional)</span>
              <input value={form.serial_number} onChange={(e) => set('serial_number', e.target.value)} className="field w-full" />
            </label>
            {athletes.length > 0 && (
              <label className="grid content-start gap-1.5 sm:col-span-2">
                <span className="leading-none font-medium">Asignado a</span>
                <select value={form.assigned_to} onChange={(e) => set('assigned_to', e.target.value)} className="field w-full">
                  <option value="">Sin asignar</option>
                  {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            )}
            <label className="grid content-start gap-1.5 sm:col-span-2">
              <span className="leading-none font-medium">Notas (opcional)</span>
              <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} className="field field-area w-full resize-none" />
            </label>
            <DialogFooter className="mt-1 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
              <Button type="submit" disabled={loading}>{loading ? 'Guardando…' : 'Agregar'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
