'use client'

import { useState, type MouseEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { errorText } from '@/lib/error-text'

/**
 * Pregunta antes de algo que no se deshace o que cambia un cobro.
 *
 * Se queda abierta hasta que la acción termina: si falla, la persona sigue donde estaba. Va fuera del
 * menú que la abre, porque el menú desaparece al elegir una opción.
 */
export function ConfirmDialog({ open, onClose, title, description, action, dismiss = 'Cancelar', destructive, run, done, failed }: {
  open: boolean
  onClose: () => void
  title: string
  description: ReactNode
  /** Texto del botón que confirma. */
  action: string
  /** Texto del botón que se arrepiente, por si «Cancelar» se confunde con la acción. */
  dismiss?: string
  destructive?: boolean
  run: () => Promise<unknown>
  /** Aviso cuando resultó. */
  done: string
  /** Aviso cuando falló: qué pasó y qué se puede hacer. */
  failed: string
}) {
  const [saving, setSaving] = useState(false)

  async function confirm(e: MouseEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await run()
      toast.success(done)
      onClose()
    } catch (err) {
      toast.error(errorText(err, failed))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>{dismiss}</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? 'destructive' : 'default'} disabled={saving} onClick={confirm}>
            {saving ? 'Un momento…' : action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
