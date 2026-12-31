'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { updateAthlete } from '@/lib/actions/athletes'
import { errorText } from '@/lib/error-text'

/** Notas del club sobre una persona, siempre abiertas para escribir. */
export function NotesForm({ athleteId, person, notes }: { athleteId: string; person: string; notes: string }) {
  const [text, setText] = useState(notes)
  const [saving, setSaving] = useState(false)
  const changed = text.trim() !== notes.trim()

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      // Vacío y no `undefined`: borrar la nota también se guarda.
      const { error } = await updateAthlete(athleteId, { notes: text.trim() })
      if (error) toast.error(error)
      else toast.success('Notas guardadas')
    } catch (err) {
      toast.error(errorText(err, 'No se pudieron guardar las notas. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3">
      <textarea
        aria-label={`Notas sobre ${person}`}
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Objetivos, indicaciones para la clase, acuerdos con la familia…"
        className="field field-area w-full"
      />
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-muted-foreground">Solo las ve tu equipo.</p>
        <Button type="submit" disabled={saving || !changed}>{saving ? 'Guardando…' : 'Guardar notas'}</Button>
      </div>
    </form>
  )
}
