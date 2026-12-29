'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { acceptMyAgreement } from '@/lib/actions/agreements'

interface Props {
  templateId: string
  /** Versión del documento que se está mostrando; el servidor la valida al aceptar. */
  version: number
  /** Documento ya con los datos del alumno. Es texto plano: se muestra tal cual, sin HTML. */
  content: string
}

/** Documento + casilla "he leído" + botón "Acepto", como unos términos y condiciones. */
export function AgreementAcceptForm({ templateId, version, content }: Props) {
  const router = useRouter()
  const checkboxId = useId()
  const [checked, setChecked] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleAccept() {
    if (!checked || loading) return
    setLoading(true)
    try {
      const result = await acceptMyAgreement(templateId, version)
      if (result.ok) {
        toast.success('Acuerdo aceptado')
      } else {
        toast.error(result.error)
        if (result.outdated) setChecked(false)
      }
      // Con éxito el acuerdo sale de la lista; si quedó desactualizado se carga el texto vigente.
      if (result.ok || result.outdated) router.refresh()
    } catch {
      toast.error('No se pudo registrar tu aceptación. Revisa tu conexión e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-3">
      <div
        tabIndex={0}
        role="document"
        aria-label="Texto del acuerdo"
        className="max-h-[55dvh] overflow-y-auto rounded-lg border bg-muted/50 p-4 leading-relaxed break-words whitespace-pre-wrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {content}
      </div>

      <label htmlFor={checkboxId} className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          disabled={loading}
          className="size-5 shrink-0 cursor-pointer accent-primary"
        />
        <span>He leído este documento y lo acepto.</span>
      </label>

      <Button type="button" size="lg" onClick={handleAccept} disabled={!checked || loading} className="w-full">
        {loading ? 'Guardando…' : 'Acepto'}
      </Button>
    </div>
  )
}
