'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { errorText } from '@/lib/error-text'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/**
 * Ventana con el título fijo: lo de adentro se desplaza. Tocar fuera no la cierra, para no perder lo
 * escrito. Al cerrarse desmonta su contenido, así que un formulario con estado propio parte de cero.
 */
export function FormDialog({ open, onClose, title, description, className, children }: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  className?: string
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent
        {...(!description && { 'aria-describedby': undefined })}
        onInteractOutside={(e) => e.preventDefault()}
        className={cn('flex max-h-[90dvh] flex-col gap-0 p-0 sm:max-w-md', className)}
      >
        <DialogHeader className="px-6 pt-6 pr-14 pb-4">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** La parte de la ventana que se desplaza. */
export function DialogBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('min-h-0 flex-1 overflow-y-auto px-6 pb-6', className)}>{children}</div>
}

/** Formulario dentro de `FormDialog`. Si `run` lanza un error, se muestra sobre los botones y no se cierra. */
export function DialogForm({ run, failed, submit, saving = 'Guardando…', cancel = 'Cancelar', onCancel, disabled, children }: {
  run: () => Promise<unknown>
  /** Qué decir si falla sin explicar por qué: qué pasó y qué se puede hacer. */
  failed: string
  submit: string
  /** Texto del botón mientras `run` trabaja. */
  saving?: string
  cancel?: string
  onCancel: () => void
  disabled?: boolean
  children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await run()
    } catch (err) {
      setError(errorText(err, failed))
    }
    setBusy(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
      <DialogBody>{children}</DialogBody>
      <div className="border-t border-row px-6 py-4">
        {error && <p role="alert" className="mb-3 text-danger">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>{cancel}</Button>
          <Button type="submit" disabled={busy || disabled}>{busy ? saving : submit}</Button>
        </DialogFooter>
      </div>
    </form>
  )
}
