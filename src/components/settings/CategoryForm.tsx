'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createCategory, deleteCategory, updateCategory, type ClubCategory } from '@/lib/actions/categories'
import { cn } from '@/lib/utils'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { TextField } from './fields'
import { RowMenu } from '@/components/ui/row-menu'
import { errorText } from '@/lib/error-text'

const COLORS = [
  { value: '#6366f1', label: 'Índigo' },
  { value: '#3b82f6', label: 'Azul' },
  { value: '#0ea5e9', label: 'Celeste' },
  { value: '#14b8a6', label: 'Turquesa' },
  { value: '#10b981', label: 'Verde' },
  { value: '#f59e0b', label: 'Ámbar' },
  { value: '#f97316', label: 'Naranjo' },
  { value: '#ef4444', label: 'Rojo' },
  { value: '#ec4899', label: 'Rosado' },
  { value: '#8b5cf6', label: 'Violeta' },
]

function CategoryFields({ category, order, onClose }: { category?: ClubCategory; order: number; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState(category?.name ?? '')
  const [description, setDescription] = useState(category?.description ?? '')
  // Una categoría sin color sigue sin él hasta que se elija uno.
  const [color, setColor] = useState(category ? category.color ?? '' : COLORS[0].value)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { toast.error('Escribe el nombre de la categoría'); return }
    const values = { name: name.trim(), color: color || null, description: description.trim() || null }
    setSaving(true)
    try {
      if (category) await updateCategory(category.id, values)
      else await createCategory({ ...values, sort_order: order, is_active: true })
      toast.success(category ? 'Categoría guardada' : 'Categoría creada')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar la categoría. Inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <TextField label="Nombre" required value={name} onChange={setName} placeholder="Ej.: Infantil, Juvenil, Adultos" />
      <TextField label="Descripción (opcional)" value={description} onChange={setDescription} />
      <fieldset>
        <legend className="mb-1.5 text-sm leading-none font-medium">Color</legend>
        <div className="-mx-1.5 flex flex-wrap items-center">
          {COLORS.map((c) => (
            <label key={c.value} title={c.label} className="grid size-11 cursor-pointer place-items-center md:size-9">
              <input type="radio" name="category-color" checked={color === c.value} onChange={() => setColor(c.value)} className="peer sr-only" />
              <span
                className={cn('size-6 rounded-full peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50', color === c.value && 'outline-2 outline-offset-2 outline-foreground')}
                style={{ backgroundColor: c.value }}
              />
              <span className="sr-only">{c.label}</span>
            </label>
          ))}
          <input
            type="color"
            aria-label="Otro color"
            title="Otro color"
            value={color || COLORS[0].value}
            onChange={(e) => setColor(e.target.value)}
            className="ml-1.5 size-11 cursor-pointer rounded-lg border bg-background p-1 md:size-9"
          />
        </div>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : category ? 'Guardar cambios' : 'Crear categoría'}</Button>
      </DialogFooter>
    </form>
  )
}

function CategoryDialog({ category, order = 0, open, onClose }: { category?: ClubCategory; order?: number; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{category ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
        </DialogHeader>
        <CategoryFields category={category} order={order} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

/** `order` es el lugar que tomará en la lista: al final. */
export function NewCategoryButton({ order }: { order: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Nueva categoría</Button>
      <CategoryDialog order={order} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function CategoryActions({ category }: { category: ClubCategory }) {
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)

  async function toggle() {
    try {
      await updateCategory(category.id, { is_active: !category.is_active })
      toast.success(category.is_active ? 'Categoría desactivada' : 'Categoría activada')
    } catch (err) {
      toast.error(errorText(err, 'No se pudo cambiar el estado de la categoría. Inténtalo de nuevo.'))
    }
  }

  return (
    <>
      <RowMenu
        label={`Más acciones de ${category.name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: category.is_active ? 'Desactivar' : 'Activar', icon: Power, onSelect: toggle },
          { label: 'Eliminar', icon: Trash2, onSelect: () => setDialog('delete'), destructive: true },
        ]}
      />
      <CategoryDialog category={category} open={dialog === 'edit'} onClose={close} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar ${category.name}?`}
        description="No se puede deshacer. Si solo quieres dejar de usarla, desactívala."
        action="Eliminar categoría"
        destructive
        run={() => deleteCategory(category.id)}
        done="Categoría eliminada"
        failed="No se pudo eliminar la categoría. Inténtalo de nuevo."
      />
    </>
  )
}
