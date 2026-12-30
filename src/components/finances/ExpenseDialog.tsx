'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createExpense, updateExpense, type ExpenseInput } from '@/lib/actions/finances'
import { todayYmd } from '@/lib/billing-utils'
import { errorText } from '@/lib/error-text'
import { Field, MoneyInput } from './Field'
import { EXPENSE_CATEGORIES, expenseCategoryLabel } from './labels'

export interface EditableExpense {
  id: string
  concept: string
  category: string
  amount: number
  date: string
  paid_to: string | null
  notes: string | null
}

type SupplierOption = { id: string; name: string }

export function NewExpenseButton({ suppliers }: { suppliers: SupplierOption[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><Plus />Registrar gasto</Button>
      <ExpenseDialog suppliers={suppliers} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Registra un gasto o, si recibe uno, lo corrige. */
export function ExpenseDialog({ expense, suppliers = [], open, onClose }: {
  expense?: EditableExpense
  /** Solo al registrar: un gasto ya guardado conserva su proveedor. */
  suppliers?: SupplierOption[]
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <ExpenseForm expense={expense} suppliers={suppliers} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

/** Va aparte para que cada vez que se abre parta con los datos guardados. */
function ExpenseForm({ expense, suppliers, onClose }: { expense?: EditableExpense; suppliers: SupplierOption[]; onClose: () => void }) {
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(() => ({
    concept: expense?.concept ?? '',
    amount: expense ? String(expense.amount) : '',
    date: expense?.date ?? todayYmd(),
    category: expense?.category ?? 'other',
    supplier_id: '',
    paid_to: expense?.paid_to ?? '',
    notes: expense?.notes ?? '',
  }))

  const field = (name: keyof typeof form) => ({
    name,
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [name]: e.target.value })),
  })

  function pickSupplier(id: string) {
    const supplier = suppliers.find((s) => s.id === id)
    setForm((prev) => ({ ...prev, supplier_id: id, paid_to: supplier?.name ?? prev.paid_to }))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const input = {
      concept: form.concept.trim(),
      category: form.category as ExpenseInput['category'],
      amount: Number(form.amount),
      date: form.date,
      paid_to: form.paid_to || null,
      notes: form.notes || null,
    }
    try {
      if (expense) await updateExpense(expense.id, input)
      else await createExpense({ ...input, supplier_id: form.supplier_id || null })
      toast.success(expense ? 'Gasto actualizado' : 'Gasto registrado')
      onClose()
    } catch (err) {
      toast.error(errorText(err, 'No se pudo guardar el gasto. Revisa los datos e inténtalo de nuevo.'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{expense ? 'Editar gasto' : 'Registrar gasto'}</DialogTitle>
      </DialogHeader>
      <Field label="Concepto">
        <input {...field('concept')} required minLength={2} placeholder="Ej.: Arriendo del local" className="field w-full" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monto"><MoneyInput {...field('amount')} min="1" required /></Field>
        <Field label="Fecha"><input {...field('date')} type="date" required className="field w-full" /></Field>
      </div>
      <Field label="Categoría">
        <select {...field('category')} className="field w-full">
          {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          {/* Hay gastos antiguos con otras categorías: sin esto, al editarlos parecerían de la primera. */}
          {expense && !EXPENSE_CATEGORIES.some((c) => c.value === expense.category) && (
            <option value={expense.category}>{expenseCategoryLabel(expense.category)}</option>
          )}
        </select>
      </Field>
      {suppliers.length > 0 && (
        <Field label="Proveedor (opcional)">
          <select {...field('supplier_id')} onChange={(e) => pickSupplier(e.target.value)} className="field w-full">
            <option value="">Sin proveedor</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
      )}
      <Field label="Pagado a (opcional)">
        <input {...field('paid_to')} placeholder="Persona o empresa" className="field w-full" />
      </Field>
      <Field label="Notas (opcional)">
        <textarea {...field('notes')} rows={2} className="field field-area w-full resize-none" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : expense ? 'Guardar' : 'Registrar gasto'}</Button>
      </DialogFooter>
    </form>
  )
}
