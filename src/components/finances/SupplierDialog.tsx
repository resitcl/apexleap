'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RowMenu } from '@/components/ui/row-menu'
import { createSupplier, deleteSupplier, updateSupplier, type SupplierInput } from '@/lib/actions/suppliers'
import { SUPPLIER_CATEGORIES } from '@/lib/constants/suppliers'
import { errorText } from '@/lib/error-text'
import { Field } from './Field'
import { ACCOUNT_TYPES, supplierCategoryLabel } from './labels'

export interface Supplier {
  id: string
  name: string
  rut: string | null
  bank_name: string | null
  account_type: string | null
  account_number: string | null
  email: string | null
  phone: string | null
  category: string
  notes: string | null
  is_active: boolean
}

export function NewSupplierButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Nuevo proveedor</Button>
      <SupplierDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Lo que se puede hacer con un proveedor, en el «…» de su fila. */
export function SupplierActions({ supplier }: { supplier: Supplier }) {
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <RowMenu
        label={`Acciones para ${supplier.name}`}
        items={[
          { label: 'Editar', icon: Pencil, onSelect: () => setDialog('edit') },
          { label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => setDialog('delete') },
        ]}
      />
      <SupplierDialog supplier={supplier} open={dialog === 'edit'} onClose={close} />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title={`¿Eliminar a ${supplier.name}?`}
        description="Se borran sus datos y no se pueden recuperar. Sus gastos se conservan. Si solo dejaste de comprarle, edítalo y márcalo como inactivo."
        action="Eliminar"
        destructive
        run={() => deleteSupplier(supplier.id)}
        done="Proveedor eliminado"
        failed="No se pudo eliminar el proveedor. Inténtalo de nuevo."
      />
    </>
  )
}

function SupplierDialog({ supplier, open, onClose }: { supplier?: Supplier; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <SupplierForm supplier={supplier} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

/** Va aparte para que cada vez que se abre parta con los datos guardados. */
function SupplierForm({ supplier, onClose }: { supplier?: Supplier; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [active, setActive] = useState(supplier?.is_active ?? true)
  const [form, setForm] = useState({
    name: supplier?.name ?? '',
    rut: supplier?.rut ?? '',
    category: supplier?.category ?? 'other',
    email: supplier?.email ?? '',
    phone: supplier?.phone ?? '',
    bank_name: supplier?.bank_name ?? '',
    account_type: supplier?.account_type ?? '',
    account_number: supplier?.account_number ?? '',
    notes: supplier?.notes ?? '',
  })

  const field = (name: keyof typeof form) => ({
    name,
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [name]: e.target.value })),
  })

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const input: SupplierInput = {
      name: form.name.trim(),
      rut: form.rut || null,
      category: form.category,
      email: form.email || null,
      phone: form.phone || null,
      bank_name: form.bank_name || null,
      account_type: (form.account_type || null) as SupplierInput['account_type'],
      account_number: form.account_number || null,
      notes: form.notes || null,
      is_active: active,
    }
    try {
      if (supplier) await updateSupplier(supplier.id, input)
      else await createSupplier(input)
      toast.success(supplier ? 'Proveedor actualizado' : 'Proveedor agregado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar el proveedor. Revisa los datos e inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{supplier ? 'Editar proveedor' : 'Nuevo proveedor'}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
        <Field label="Nombre" className="sm:col-span-2">
          <input {...field('name')} required minLength={2} autoComplete="off" placeholder="Persona o empresa" className="field w-full" />
        </Field>
        <Field label="Categoría">
          <select {...field('category')} className="field w-full">
            {SUPPLIER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            {/* Si se guardó con otra categoría, que no parezca de la primera. */}
            {supplier && !SUPPLIER_CATEGORIES.some((c) => c.value === supplier.category) && (
              <option value={supplier.category}>{supplierCategoryLabel(supplier.category)}</option>
            )}
          </select>
        </Field>
        <Field label="RUT (opcional)">
          <input {...field('rut')} autoComplete="off" placeholder="12.345.678-9" className="field w-full" />
        </Field>
        <Field label="Correo (opcional)">
          <input {...field('email')} type="email" autoComplete="off" className="field w-full" />
        </Field>
        <Field label="Teléfono (opcional)">
          <input {...field('phone')} type="tel" autoComplete="off" placeholder="+56 9 1234 5678" className="field w-full" />
        </Field>
      </div>
      <fieldset className="grid gap-x-3 gap-y-4 border-t pt-4 sm:grid-cols-2">
        <legend className="sr-only">Datos para transferirle</legend>
        <p aria-hidden className="font-semibold sm:col-span-2">Datos para transferirle</p>
        <Field label="Banco">
          <input {...field('bank_name')} autoComplete="off" className="field w-full" />
        </Field>
        <Field label="Tipo de cuenta">
          <select {...field('account_type')} className="field w-full">
            <option value="">Sin especificar</option>
            {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="Número de cuenta" className="sm:col-span-2">
          <input {...field('account_number')} inputMode="numeric" autoComplete="off" className="field w-full" />
        </Field>
      </fieldset>
      <Field label="Notas (opcional)">
        <textarea {...field('notes')} rows={2} placeholder="Ej.: Se paga los primeros cinco días del mes" className="field field-area w-full resize-none" />
      </Field>
      {supplier && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 md:min-h-0">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 shrink-0 accent-primary" />
          <span>
            <span className="block font-medium">Activo</span>
            <span className="block text-muted-foreground">Aparece al registrar un gasto.</span>
          </span>
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : supplier ? 'Guardar' : 'Agregar proveedor'}</Button>
      </DialogFooter>
    </form>
  )
}
