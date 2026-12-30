'use client'

import { useState } from 'react'
import { FileUp } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Recuadro para elegir un archivo o arrastrarlo. */
export function FileDrop({ file, onFile, accept, hint, disabled }: {
  file: File | null
  onFile: (file: File | null) => void
  /** Extensiones permitidas, separadas por coma. */
  accept: string
  /** Qué formatos sirven, en palabras. */
  hint: string
  disabled?: boolean
}) {
  const [dragging, setDragging] = useState(false)
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const dropped = e.dataTransfer.files?.[0]
        if (dropped && !disabled) onFile(dropped)
      }}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
        dragging ? 'border-primary bg-primary-soft' : 'border-border hover:border-input hover:bg-accent',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <FileUp aria-hidden className="size-7 text-muted-foreground" />
      <span className="text-sm font-medium break-all">{file ? file.name : 'Arrastra el archivo aquí o haz clic para elegirlo'}</span>
      <span className="text-xs text-muted-foreground">{file ? 'Haz clic para elegir otro archivo' : hint}</span>
      <input
        type="file"
        accept={accept}
        className="sr-only"
        disabled={disabled}
        // Vaciarlo antes de abrir: si no, volver a elegir el mismo archivo ya corregido no avisa.
        onClick={(e) => { e.currentTarget.value = '' }}
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
    </label>
  )
}
