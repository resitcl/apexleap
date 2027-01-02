'use client'

import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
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
export function ConfirmDialog({ open, onClose, title, description, action, dismiss = 'Cancelar', onDismiss, destructive, run, done, failed }: {
  open: boolean
  onClose: () => void
  title: string
  description: ReactNode
  /** Texto del botón que confirma. */
  action: string
  /** Texto del botón que se arrepiente, por si «Cancelar» se confunde con la acción. */
  dismiss?: string
  /** Lo que hace ese botón además de cerrar. Cerrar con Escape no lo llama. */
  onDismiss?: () => void
  destructive?: boolean
  /** Si resultó solo en parte, devuelve en `unfinished` lo que faltó: se avisa eso en vez de `done`. */
  run: () => Promise<unknown>
  /** Aviso cuando resultó. */
  done: string
  /** Aviso cuando falló: qué pasó y qué se puede hacer. */
  failed: string
}) {
  const [saving, setSaving] = useState(false)
  const main = useRef<HTMLButtonElement>(null)

  async function confirm(e: MouseEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const result = await run()
      const unfinished = (result as { unfinished?: string } | undefined)?.unfinished
      if (unfinished) toast.warning(unfinished, { duration: 10_000 })
      else toast.success(done)
      onClose()
    } catch (err) {
      toast.error(errorText(err, failed))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose() }}>
      <AlertDialogContent
        // Al abrir, Enter cancela. Si ese botón hace otra cosa, Enter elige el principal.
        onOpenAutoFocus={onDismiss && ((e) => { e.preventDefault(); main.current?.focus() })}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving} onClick={onDismiss}>{dismiss}</AlertDialogCancel>
          <AlertDialogAction ref={main} variant={destructive ? 'destructive' : 'default'} disabled={saving} onClick={confirm}>
            {saving ? 'Un momento…' : action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
