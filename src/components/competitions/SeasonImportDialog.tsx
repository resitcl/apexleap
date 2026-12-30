'use client'

import { useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { FileSpreadsheet, Upload } from 'lucide-react'
import { DialogBody, FormDialog } from '@/components/ui/form-dialog'
import { errorText } from '@/lib/error-text'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { DataList } from '@/components/ui/page-kit'
import type { SportVocab } from '@/lib/sport-vocab'
import { cn } from '@/lib/utils'

/** Copia local del contrato de /api/season-import (ver src/lib/season-import.ts). */
interface PlayerMatchInfo {
  excel: string
  matched: string | null
  kind: 'exact' | 'fuzzy' | 'create' | 'ambiguous'
  archived: boolean
  candidates?: string[]
}

interface SeasonImportSummary {
  season: string
  matches_created: number
  matches_updated: number
  events_written: number
  athletes_created: string[]
  unmatched_players: string[]
  players?: PlayerMatchInfo[]
}

interface SeasonImportResult {
  ok: boolean
  dry_run?: boolean
  log?: string[]
  errors?: string[]
  summary?: SeasonImportSummary
  /** Presente en respuestas 4xx/5xx ({ error: string }). */
  error?: string
}

const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB, igual que el endpoint

type Phase = 'idle' | 'previewing' | 'preview' | 'importing' | 'done'

/** Carga una temporada completa desde Excel, en dos pasos: revisar y confirmar. */
export function SeasonImportDialog({ vocab }: { vocab: SportVocab }) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [dragOver, setDragOver] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<SeasonImportResult | null>(null)
  const [error, setError] = useState('')

  const busy = phase === 'previewing' || phase === 'importing'

  function reset() {
    setPhase('idle')
    setFile(null)
    setResult(null)
    setError('')
  }

  async function upload(f: File, dryRun: boolean): Promise<SeasonImportResult> {
    const body = new FormData()
    body.append('file', f)
    if (dryRun) body.append('dry_run', '1')
    const res = await fetch('/api/season-import', { method: 'POST', body }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as SeasonImportResult | null | undefined
    // Sin mensaje del servidor queda vacío, y quien llama dice qué hacer.
    if (!data?.ok) throw new Error(data?.error)
    return data
  }

  /** Paso 1: con el archivo elegido se pide la vista previa, que no escribe nada. */
  async function handleFile(f: File) {
    if (!f.name.toLowerCase().endsWith('.xlsx')) {
      setError('El archivo tiene que ser de Excel (.xlsx).')
      return
    }
    if (f.size > MAX_FILE_BYTES) {
      setError('El archivo pesa más de 5 MB. Usa uno más liviano.')
      return
    }
    setFile(f)
    setError('')
    setPhase('previewing')
    try {
      setResult(await upload(f, true))
      setPhase('preview')
    } catch (err) {
      reset()
      setError(errorText(err, 'No se pudo leer el archivo. Revisa que sea la planilla de la temporada e inténtalo de nuevo.'))
    }
  }

  /** Paso 2: al confirmar se importa de verdad. Si falla, la vista previa sigue ahí para reintentar. */
  async function confirm() {
    if (!file) return
    setError('')
    setPhase('importing')
    try {
      setResult(await upload(file, false))
      setPhase('done')
      router.refresh()
    } catch (err) {
      setPhase('preview')
      setError(errorText(err, 'No se pudo importar la temporada. Inténtalo de nuevo.'))
    }
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) handleFile(f)
    e.target.value = ''
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    if (busy || phase === 'preview') return
    const f = e.dataTransfer.files?.[0]
    if (f) handleFile(f)
  }

  function close() {
    if (!busy) setOpen(false) // no cerrar mientras trabaja
  }

  const summary = result?.summary
  // La vista previa sigue visible mientras corre la importación real.
  const isPreview = phase === 'preview' || phase === 'importing'
  const choose = {
    title: 'Importar temporada',
    description: 'Sube un Excel con una hoja de resumen y una hoja por partido. Verás qué se va a guardar antes de confirmar.',
  }
  const { title, description } = {
    idle: choose,
    previewing: choose,
    preview: { title: 'Revisa antes de importar', description: `Temporada ${summary?.season}. Todavía no se guarda nada.` },
    importing: { title: 'Importando la temporada', description: `Temporada ${summary?.season}. No cierres esta página.` },
    done: { title: 'Temporada importada', description: `Temporada ${summary?.season}.` },
  }[phase]

  return (
    <>
      <Button type="button" variant="outline" onClick={() => { reset(); setOpen(true) }}><FileSpreadsheet />Importar temporada</Button>
      <FormDialog open={open} onClose={close} title={title} description={description} className="sm:max-w-xl">
        <DialogBody>
          <input ref={inputRef} type="file" accept=".xlsx" className="hidden" onChange={onFileChange} />
          {(phase === 'idle' || phase === 'previewing') && (
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={cn(
                'flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-input px-4 py-8 text-center outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
                dragOver ? 'border-primary bg-primary-soft' : 'enabled:hover:bg-accent',
              )}
            >
              <Upload aria-hidden className="mb-1 size-5 text-muted-foreground" />
              <span className="font-medium">{busy ? 'Leyendo el archivo…' : 'Elige el archivo o arrástralo aquí'}</span>
              <span className="text-xs text-muted-foreground">Excel (.xlsx) de hasta 5 MB</span>
            </button>
          )}
          {error && phase === 'idle' && <p role="alert" className="mt-3 text-danger">{error}</p>}
          {result && summary && <ImportSummary result={result} summary={summary} isPreview={isPreview} vocab={vocab} />}
        </DialogBody>
        {summary && (
          <div className="border-t px-5 py-4">
            {error && <p role="alert" className="mb-3 text-danger">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset} disabled={busy}>{isPreview ? 'Elegir otro archivo' : 'Importar otro archivo'}</Button>
              {isPreview
                ? <Button type="button" onClick={confirm} disabled={busy}>{busy ? 'Importando…' : 'Importar'}</Button>
                : <Button type="button" onClick={close}>Listo</Button>}
            </DialogFooter>
          </div>
        )}
      </FormDialog>
    </>
  )
}

/** Qué se va a guardar, o qué se guardó. Lo que hay que resolver a mano va primero. */
function ImportSummary({ result, summary, isPreview, vocab }: {
  result: SeasonImportResult
  summary: SeasonImportSummary
  isPreview: boolean
  vocab: SportVocab
}) {
  const noun = vocab.athletes.toLowerCase()
  const players = summary.players ?? []
  const of = (kind: PlayerMatchInfo['kind']) => players.filter((p) => p.kind === kind)
  const [exact, fuzzy, created, ambiguous] = [of('exact'), of('fuzzy'), of('create'), of('ambiguous')]
  const warnings = result.errors ?? []
  const log = result.log ?? []
  const archived = (p: PlayerMatchInfo) => p.archived && <span className="text-warning"> (ficha archivada)</span>

  return (
    <div className="space-y-5">
      <DataList
        items={[
          { label: isPreview ? 'Partidos nuevos' : 'Partidos creados', value: summary.matches_created },
          { label: isPreview ? 'Partidos que se actualizan' : 'Partidos actualizados', value: summary.matches_updated },
          { label: isPreview ? 'Estadísticas por guardar' : 'Estadísticas guardadas', value: summary.events_written.toLocaleString('es-CL') },
          { label: isPreview ? 'Fichas nuevas' : 'Fichas creadas', value: summary.athletes_created.length },
        ]}
      />

      {ambiguous.length > 0 && (
        <Group title={`Nombres que calzan con más de una ficha (${ambiguous.length})`} hint="Sus estadísticas no se importan. Escribe el nombre completo en el Excel y súbelo de nuevo." warn>
          {ambiguous.map((p) => <li key={p.excel}>{p.excel}: puede ser {p.candidates?.join(' o ')}</li>)}
        </Group>
      )}
      {summary.unmatched_players.length > 0 && (
        <Group title={`Sin ficha (${summary.unmatched_players.length})`} hint="No se pudieron crear y sus estadísticas quedaron fuera." warn>
          <li>{summary.unmatched_players.join(', ')}</li>
        </Group>
      )}
      {warnings.length > 0 && (
        <Group title={`Advertencias (${warnings.length})`} warn>
          {warnings.map((w, i) => <li key={i}>{w}</li>)}
        </Group>
      )}
      {fuzzy.length > 0 && (
        <Group title={`Reconocidos por parte del nombre (${fuzzy.length})`} hint={isPreview ? 'Revisa que cada uno sea quien corresponde.' : undefined}>
          {fuzzy.map((p) => <li key={p.excel}>{p.excel} es <span className="text-foreground">{p.matched}</span>{archived(p)}</li>)}
        </Group>
      )}
      {created.length > 0 && (
        <Group title={isPreview ? `Se crean como ${noun} (${created.length})` : `Fichas creadas (${created.length})`}>
          <li>{created.map((p) => p.excel).join(', ')}</li>
        </Group>
      )}
      {exact.length > 0 && (
        <Group title={`Reconocidos por su nombre (${exact.length})`} collapsed>
          {exact.map((p) => <li key={p.excel}>{p.excel}{archived(p)}</li>)}
        </Group>
      )}
      {log.length > 0 && (
        <Group title={`Detalle de cada paso (${log.length})`} collapsed>
          {log.map((line, i) => <li key={i}>{line}</li>)}
        </Group>
      )}
    </div>
  )
}

function Group({ title, hint, warn, collapsed, children }: {
  title: string
  hint?: string
  /** Hay algo que revisar. */
  warn?: boolean
  /** Parte cerrado: es solo para quien quiera comprobarlo. */
  collapsed?: boolean
  children: ReactNode
}) {
  const list = <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-muted-foreground">{children}</ul>
  if (collapsed) {
    return (
      <details>
        <summary className="cursor-pointer rounded-md font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{title}</summary>
        {list}
      </details>
    )
  }
  return (
    <section>
      <h3 className={cn('font-medium', warn && 'text-warning')}>{title}</h3>
      {hint && <p className="text-muted-foreground">{hint}</p>}
      {list}
    </section>
  )
}
