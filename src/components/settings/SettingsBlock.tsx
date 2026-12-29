'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/page-kit'
import { errorText } from '@/lib/error-text'

/** Una columna angosta: en una línea muy larga cuesta leer y el interruptor queda lejos de su texto. */
export function SettingsColumn({ children }: { children: ReactNode }) {
  return <div className="flex w-full max-w-3xl flex-col gap-6">{children}</div>
}

/** Valores de un bloque de ajustes, y si hay cambios sin guardar. */
export function useBlock<T extends object>(initial: T) {
  const [saved, setSaved] = useState(initial)
  const [values, setValues] = useState(initial)

  return {
    values,
    set: (patch: Partial<T>) => setValues((v) => ({ ...v, ...patch })),
    changed: JSON.stringify(values) !== JSON.stringify(saved),
    /** Da por guardado lo que está en pantalla o, si se indica, solo ese cambio. */
    commit: (patch: Partial<T> = values) => {
      setSaved((v) => ({ ...v, ...patch }))
      setValues((v) => ({ ...v, ...patch }))
    },
  }
}

/** Bloque de ajustes con su propio botón Guardar, que se activa al cambiar algo. */
export function SettingsBlock({ title, description, block, busy, save, done, failed = 'No se pudieron guardar los cambios. Inténtalo de nuevo.', children }: {
  title: ReactNode
  description?: ReactNode
  block: { changed: boolean; commit: () => void }
  /** Se está guardando otro bloque que comparte los mismos datos. */
  busy?: boolean
  save: () => Promise<unknown>
  /** Aviso cuando resultó. */
  done: string
  /** Aviso cuando falló: qué pasó y qué se puede hacer. */
  failed?: string
  children: ReactNode
}) {
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await save()
      block.commit()
      toast.success(done)
    } catch (err) {
      toast.error(errorText(err, failed))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <Panel title={title}>
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          {description && <p className="-mt-1 text-muted-foreground">{description}</p>}
          {children}
        </fieldset>
        <div className="mt-4 flex justify-end">
          <Button type="submit" disabled={!block.changed || saving || busy}>{saving ? 'Guardando…' : 'Guardar'}</Button>
        </div>
      </Panel>
    </form>
  )
}
