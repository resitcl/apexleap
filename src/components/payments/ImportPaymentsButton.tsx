'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Upload, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { formatClp } from '@/lib/payment-import-format'
import type { ImportChangeKind, ImportIssue, ImportPlan, PlannedChange } from '@/lib/payment-import'

const ENDPOINT = '/api/athletes/payment-status-import'

/** Orden y textos de los grupos del resumen. */
const KINDS: { kind: ImportChangeKind; label: string; tone: string }[] = [
  { kind: 'pay', label: 'Se marcarán como pagadas', tone: 'text-emerald-600 dark:text-emerald-400' },
  { kind: 'create', label: 'Cobros nuevos', tone: 'text-sky-600 dark:text-sky-400' },
  { kind: 'update', label: 'Cuotas impagas que cambian', tone: 'text-amber-600 dark:text-amber-400' },
  { kind: 'waive', label: 'Se condonarán', tone: 'text-violet-600 dark:text-violet-400' },
  { kind: 'correct', label: 'Pagos ya registrados que se corrigen', tone: 'text-slate-600 dark:text-slate-300' },
]

type Preview = {
  ok: true
  fingerprint: string
  changes: PlannedChange[]
  warnings: ImportIssue[]
  totals: ImportPlan['totals']
  receiptCandidates: number
  stale?: boolean
}
type Failure = { ok: false; error?: string; errors?: ImportIssue[]; warnings?: ImportIssue[] }
type Applied = { ok: true; applied: number; failed: { row: number; message: string }[] }

type Step =
  | { name: 'upload' }
  | { name: 'checking' }
  | { name: 'errors'; errors: ImportIssue[] }
  | { name: 'review'; preview: Preview }
  | { name: 'applying'; preview: Preview }
  | { name: 'done'; preview: Preview; result: Applied }

function issueLine(i: ImportIssue): string {
  const where = i.row ? `Fila ${i.row}${i.athlete ? ` · ${i.athlete}` : ''}` : 'Archivo'
  return `${where}: ${i.message}`
}

/**
 * Sube la hoja "Cuotas" editada del Excel de estado de pagos: valida, muestra el resumen de cambios
 * y, solo al confirmar, los aplica. Si el archivo tiene un solo error no se aplica nada.
 */
export function ImportPaymentsButton({ className }: { className?: string }) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [step, setStep] = useState<Step>({ name: 'upload' })
  const [sendReceipts, setSendReceipts] = useState(false)

  function reset() {
    setFile(null)
    setSendReceipts(false)
    setStep({ name: 'upload' })
    if (inputRef.current) inputRef.current.value = ''
  }

  function handleOpenChange(next: boolean) {
    if (step.name === 'applying' || step.name === 'checking') return // no cerrar a medio proceso
    setOpen(next)
    if (!next) reset()
  }

  async function send(mode: 'preview' | 'apply', preview?: Preview): Promise<Preview | Failure | Applied> {
    const body = new FormData()
    body.set('file', file!)
    body.set('mode', mode)
    if (preview) body.set('fingerprint', preview.fingerprint)
    body.set('sendReceipts', String(sendReceipts))
    const res = await fetch(ENDPOINT, { method: 'POST', body })
    const json = (await res.json().catch(() => null)) as Preview | Failure | Applied | null
    if (!json) return { ok: false, error: 'No se pudo procesar el archivo. Inténtalo de nuevo.' }
    return json
  }

  function showFailure(r: Failure) {
    const errors = r.errors?.length ? r.errors : [{ row: null, message: r.error ?? 'No se pudo procesar el archivo.' }]
    setStep({ name: 'errors', errors })
  }

  async function check() {
    if (!file) return
    setStep({ name: 'checking' })
    try {
      const r = await send('preview')
      if (!r.ok) return showFailure(r)
      setStep({ name: 'review', preview: r as Preview })
    } catch {
      showFailure({ ok: false })
    }
  }

  async function apply(preview: Preview) {
    setStep({ name: 'applying', preview })
    try {
      const r = await send('apply', preview)
      if (!r.ok) return showFailure(r)
      if ('fingerprint' in r) {
        // Algo cambió en Apex desde la revisión: se muestra el resumen nuevo para confirmar otra vez.
        setStep({ name: 'review', preview: r })
        return
      }
      const result = r as Applied
      setStep({ name: 'done', preview, result })
      router.refresh()
      if (result.failed.length === 0) toast.success(`Importación lista: ${result.applied} cambios aplicados`)
    } catch {
      showFailure({ ok: false, error: 'Se perdió la conexión mientras se aplicaban los cambios. Revisa Pagos antes de volver a importar.' })
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={cn('gap-2', className)}
        onClick={() => setOpen(true)}
        title="Sube el Excel de estado de pagos con la hoja Cuotas editada"
      >
        <FileUp className="w-4 h-4" />
        Importar pagos
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="sm:max-w-2xl max-h-[90vh] flex flex-col"
          showCloseButton={step.name !== 'applying' && step.name !== 'checking'}
        >
          <DialogHeader>
            <DialogTitle>Importar pagos desde Excel</DialogTitle>
            <DialogDescription>
              {step.name === 'upload' || step.name === 'checking'
                ? 'Sube el archivo de "Estado de pagos" con la hoja Cuotas editada. Antes de aplicar nada verás un resumen de los cambios.'
                : step.name === 'errors'
                  ? 'El archivo tiene problemas. No se aplicó ningún cambio.'
                  : step.name === 'done'
                    ? 'Importación terminada.'
                    : 'Revisa los cambios antes de confirmar.'}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto -mx-6 px-6">
            {(step.name === 'upload' || step.name === 'checking') && (
              <UploadStep
                file={file}
                inputRef={inputRef}
                disabled={step.name === 'checking'}
                onFile={(f) => setFile(f)}
              />
            )}
            {step.name === 'errors' && <ErrorsStep errors={step.errors} />}
            {(step.name === 'review' || step.name === 'applying') && (
              <ReviewStep
                preview={step.preview}
                sendReceipts={sendReceipts}
                onSendReceipts={setSendReceipts}
                disabled={step.name === 'applying'}
              />
            )}
            {step.name === 'done' && <DoneStep preview={step.preview} result={step.result} />}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            {(step.name === 'upload' || step.name === 'checking') && (
              <>
                <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={step.name === 'checking'}>
                  Cancelar
                </Button>
                <Button onClick={check} disabled={!file || step.name === 'checking'} className="gap-2">
                  {step.name === 'checking' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {step.name === 'checking' ? 'Revisando el archivo…' : 'Revisar archivo'}
                </Button>
              </>
            )}
            {step.name === 'errors' && (
              <>
                <Button variant="outline" onClick={() => handleOpenChange(false)}>
                  Cerrar
                </Button>
                <Button onClick={reset} className="gap-2">
                  <Upload className="w-4 h-4" /> Subir otro archivo
                </Button>
              </>
            )}
            {(step.name === 'review' || step.name === 'applying') && (
              <ReviewActions
                preview={step.preview}
                applying={step.name === 'applying'}
                onCancel={() => handleOpenChange(false)}
                onConfirm={() => apply(step.preview)}
              />
            )}
            {step.name === 'done' && <Button onClick={() => handleOpenChange(false)}>Cerrar</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function UploadStep({
  file,
  inputRef,
  disabled,
  onFile,
}: {
  file: File | null
  inputRef: React.RefObject<HTMLInputElement | null>
  disabled: boolean
  onFile: (f: File | null) => void
}) {
  const [dragging, setDragging] = useState(false)
  return (
    <div className="space-y-4">
      <ol className="space-y-1.5 text-sm text-muted-foreground list-decimal pl-5">
        <li>Descarga <span className="font-medium text-foreground">Estado de pagos</span> (botón al lado).</li>
        <li>
          Edita la hoja <span className="font-medium text-foreground">Cuotas</span>: marca pagos, cambia montos o
          fechas, condona o agrega cobros. La hoja <span className="font-medium text-foreground">Instrucciones</span>{' '}
          explica cada caso.
        </li>
        <li>Súbelo aquí. No hace falta adjuntar comprobantes.</li>
      </ol>

      <label
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const f = e.dataTransfer.files?.[0]
          if (f && !disabled) onFile(f)
        }}
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center cursor-pointer transition-colors',
          dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/40',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <FileUp className="w-7 h-7 text-muted-foreground" />
        {file ? (
          <>
            <span className="text-sm font-medium break-all">{file.name}</span>
            <span className="text-xs text-muted-foreground">Haz clic para elegir otro archivo</span>
          </>
        ) : (
          <>
            <span className="text-sm font-medium">Arrastra el archivo aquí o haz clic para elegirlo</span>
            <span className="text-xs text-muted-foreground">Excel (.xlsx)</span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.xlsm,.csv"
          className="sr-only"
          disabled={disabled}
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  )
}

function ErrorsStep({ errors }: { errors: ImportIssue[] }) {
  const sorted = [...errors].sort((a, b) => (a.row ?? 0) - (b.row ?? 0))
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
        <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <p>
          {errors.length === 1 ? 'Hay 1 problema' : `Hay ${errors.length} problemas`}. Corrígelos en el Excel y vuelve a
          subirlo; mientras haya alguno no se importa nada.
        </p>
      </div>
      <ul className="divide-y rounded-md border text-sm">
        {sorted.map((e, i) => (
          <li key={i} className="px-3 py-2">
            <span className="font-medium">
              {e.row ? `Fila ${e.row}` : 'Archivo'}
              {e.athlete ? ` · ${e.athlete}` : ''}
            </span>
            <span className="text-muted-foreground">: {e.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ReviewStep({
  preview,
  sendReceipts,
  onSendReceipts,
  disabled,
}: {
  preview: Preview
  sendReceipts: boolean
  onSendReceipts: (v: boolean) => void
  disabled: boolean
}) {
  const { changes, warnings, totals, receiptCandidates } = preview
  const groups = KINDS.map((k) => ({ ...k, items: changes.filter((c) => c.kind === k.kind) })).filter(
    (g) => g.items.length > 0,
  )

  return (
    <div className="space-y-4">
      {preview.stale && (
        <Notice tone="amber">
          Los datos cambiaron en Apex mientras revisabas (por ejemplo, entró un pago). Este es el resumen actualizado:
          revísalo y confirma de nuevo.
        </Notice>
      )}

      {changes.length === 0 ? (
        <Notice tone="slate">
          El archivo no tiene cambios respecto de lo que hay en Apex ({totals.rows} filas revisadas).
        </Notice>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {groups.map((g) => (
              <div key={g.kind} className="rounded-md border px-3 py-2">
                <div className={cn('text-lg font-semibold tabular-nums', g.tone)}>{g.items.length}</div>
                <div className="text-xs text-muted-foreground leading-tight">{g.label}</div>
                <div className="text-xs font-medium tabular-nums mt-0.5">{formatClp(totals.byKind[g.kind].amount)}</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {totals.rows} filas revisadas · {changes.length} con cambios · {totals.unchanged} sin cambios
          </p>
        </>
      )}

      {warnings.length > 0 && (
        <details className="rounded-md border border-amber-200 bg-amber-50 text-sm dark:border-amber-900/50 dark:bg-amber-950/30" open={warnings.length <= 5}>
          <summary className="cursor-pointer px-3 py-2 font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {warnings.length === 1 ? '1 advertencia' : `${warnings.length} advertencias`} (no impiden importar)
          </summary>
          <ul className="px-3 pb-2 space-y-1 text-amber-900 dark:text-amber-200">
            {warnings.map((w, i) => (
              <li key={i}>{issueLine(w)}</li>
            ))}
          </ul>
        </details>
      )}

      {groups.map((g) => (
        <div key={g.kind} className="space-y-1.5">
          <h4 className={cn('text-sm font-semibold', g.tone)}>
            {g.label} ({g.items.length})
          </h4>
          <ul className="divide-y rounded-md border text-sm">
            {g.items.map((c) => (
              <li key={c.row} className="px-3 py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium truncate">
                    {c.athleteName} <span className="font-normal text-muted-foreground">· {c.concept}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                    Fila {c.row} · {formatClp(c.amount)}
                  </span>
                </div>
                {c.details.length > 0 && (
                  <div className="text-xs text-muted-foreground mt-0.5">{c.details.join(' · ')}</div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {receiptCandidates > 0 && (
        <label className="flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={sendReceipts}
            disabled={disabled}
            onChange={(e) => onSendReceipts(e.target.checked)}
          />
          <span>
            Enviar comprobante de pago por correo a los alumnos
            <span className="block text-xs text-muted-foreground">
              {receiptCandidates === 1 ? '1 pago de plan' : `${receiptCandidates} pagos de plan`}. Si no lo marcas, no se
              les envía nada.
            </span>
          </span>
        </label>
      )}
    </div>
  )
}

function ReviewActions({
  preview,
  applying,
  onCancel,
  onConfirm,
}: {
  preview: Preview
  applying: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const n = preview.changes.length
  if (n === 0) return <Button onClick={onCancel}>Cerrar</Button>
  return (
    <>
      <Button variant="outline" onClick={onCancel} disabled={applying}>
        Cancelar
      </Button>
      <Button onClick={onConfirm} disabled={applying} className="gap-2">
        {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
        {applying ? 'Aplicando cambios…' : `Confirmar e importar ${n === 1 ? '1 cambio' : `${n} cambios`}`}
      </Button>
    </>
  )
}

function DoneStep({ preview, result }: { preview: Preview; result: Applied }) {
  const byRow = useMemo(() => new Map(preview.changes.map((c) => [c.row, c])), [preview.changes])
  return (
    <div className="space-y-3">
      <Notice tone={result.failed.length === 0 ? 'emerald' : 'amber'}>
        {result.applied === 1 ? 'Se aplicó 1 cambio.' : `Se aplicaron ${result.applied} cambios.`}
        {result.failed.length > 0 &&
          ` ${result.failed.length === 1 ? '1 fila no se pudo aplicar' : `${result.failed.length} filas no se pudieron aplicar`}; el resto quedó guardado.`}
      </Notice>
      {result.failed.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {result.failed.map((f) => {
            const c = byRow.get(f.row)
            return (
              <li key={f.row} className="px-3 py-2">
                <span className="font-medium">
                  Fila {f.row}
                  {c ? ` · ${c.athleteName} · ${c.concept}` : ''}
                </span>
                <span className="text-muted-foreground">: {f.message}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Notice({ tone, children }: { tone: 'amber' | 'slate' | 'emerald'; children: React.ReactNode }) {
  const styles = {
    amber: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200',
    slate: 'border-border bg-muted/40 text-foreground',
    emerald:
      'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200',
  }[tone]
  const Icon = tone === 'emerald' ? CheckCircle2 : AlertTriangle
  return (
    <div className={cn('flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm', styles)}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}
