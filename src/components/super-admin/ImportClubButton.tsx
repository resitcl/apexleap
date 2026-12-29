'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Download, FileUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { FileDrop } from '@/components/ui/file-drop'
import { DialogBody, DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { Callout, DataList } from '@/components/ui/page-kit'
import type { ClubImportResult } from '@/lib/club-import'

const FAILED = 'No se pudo importar el archivo. Inténtalo de nuevo.'

/** Crea un club completo a partir de la plantilla de Excel. */
export function ImportClubButton() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ClubImportResult | null>(null)

  function close() {
    setOpen(false)
    setFile(null)
    setResult(null)
  }

  async function upload() {
    const body = new FormData()
    body.set('file', file!)
    const res = await fetch('/api/club-import', { method: 'POST', body })
    const answer = (await res.json().catch(() => null)) as (ClubImportResult & { error?: string }) | null
    // Aunque falle a medias el club puede haber quedado creado: la lista se actualiza igual.
    router.refresh()
    if (!res.ok || !answer) throw new Error(answer?.error ?? FAILED)
    setResult(answer)
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><FileUp />Importar club</Button>
      <FormDialog
        open={open}
        onClose={close}
        title={result ? 'Club importado' : 'Importar un club'}
        description={result ? undefined : 'Crea un club completo desde Excel: categorías, planes, sedes, clases y alumnos.'}
      >
        {result ? <Result result={result} onClose={close} /> : (
          <DialogForm run={upload} failed={FAILED} submit="Importar club" saving="Importando…" onCancel={close} disabled={!file}>
            <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
              <li>Descarga la plantilla y llénala. Su primera hoja explica cada columna.</li>
              <li>Súbela aquí. El club se crea nuevo y tú quedas como administrador.</li>
            </ol>
            <Button asChild variant="outline" className="my-4 w-full">
              <a href="/api/club-template" download><Download />Descargar plantilla</a>
            </Button>
            <FileDrop file={file} onFile={setFile} accept=".xlsx,.xls" hint="Excel (.xlsx), hasta 5 MB" />
          </DialogForm>
        )}
      </FormDialog>
    </>
  )
}

function Result({ result, onClose }: { result: ClubImportResult; onClose: () => void }) {
  const { created, problems } = result
  const lines: [string, number][] = [
    ['Categorías', created.categories],
    ['Planes', created.plans],
    ['Sedes', created.venues],
    ['Entrenadores', created.coaches],
    ['Clases', created.schedules],
    ['Alumnos', created.athletes],
    ['Competencias', created.competitions],
    ['Reglas', created.rules],
  ]
  return (
    <>
      <DialogBody className="space-y-4">
        <p><span className="font-medium">{result.clubName}</span> quedó creado con:</p>
        <DataList items={lines.map(([label, value]) => value > 0 && { label, value })} />
        {problems.length > 0 && (
          <Callout>
            <p className="font-medium">{problems.length === 1 ? 'Una fila no se cargó del todo' : `${problems.length} filas no se cargaron del todo`}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">{problems.map((problem, i) => <li key={i}>{problem}</li>)}</ul>
          </Callout>
        )}
      </DialogBody>
      <div className="border-t px-5 py-4">
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cerrar</Button>
          <Button asChild onClick={onClose}><Link href={`/super-admin/clubs/${result.clubId}`}>Ver el club</Link></Button>
        </DialogFooter>
      </div>
    </>
  )
}
