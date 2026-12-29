'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CheckList } from '@/components/ui/check-list'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { bulkUpdateAthleteStatus, getAthleteNames } from '@/lib/actions/athletes'
import { errorText } from '@/lib/error-text'
import { plural } from '@/lib/format'
import { plain } from '@/lib/search-text'

type Status = 'active' | 'suspended' | 'inactive'

const STATUSES: Record<Status, { label: string; action: string; effect: string }> = {
  suspended: {
    label: 'Suspendido',
    action: 'Suspender',
    effect: 'Su plan queda en pausa y no se emiten cuotas nuevas. Lo que ya deben se mantiene.',
  },
  active: {
    label: 'Activo',
    action: 'Activar',
    effect: 'Si su plan estaba en pausa, sigue desde hoy. No se cobra el tiempo que estuvo detenido.',
  },
  inactive: {
    label: 'Inactivo',
    action: 'Dejar inactivos',
    effect: 'Su plan se cancela. Para volver a cobrarles hay que asignarles uno nuevo.',
  },
}

/** Cambiar el estado de varias personas a la vez, por ejemplo durante las vacaciones. */
export function BulkStatusButton({ athlete, athletes }: {
  /** Cómo les dice el club, en minúscula: «alumno» y «alumnos». */
  athlete: string
  athletes: string
}) {
  const [open, setOpen] = useState(false)
  /** `null` mientras se cargan. */
  const [people, setPeople] = useState<{ id: string; name: string; status: string }[] | null>(null)
  const [status, setStatus] = useState<Status>('suspended')
  const [term, setTerm] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [saving, setSaving] = useState(false)

  const { action, effect } = STATUSES[status]
  // Quien ya está en ese estado no cambia: ni se muestra ni se cuenta.
  const candidates = people?.filter((p) => p.status !== status) ?? []
  const shown = candidates.filter((p) => plain(p.name).includes(plain(term.trim())))
  const chosen = candidates.filter((p) => selected.has(p.id))

  async function show() {
    setPeople(null)
    setSelected(new Set())
    setTerm('')
    setOpen(true)
    try {
      setPeople(await getAthleteNames())
    } catch (err) {
      toast.error(errorText(err, `No se pudieron cargar los ${athletes}. Inténtalo de nuevo.`))
      setOpen(false)
    }
  }

  async function save() {
    setSaving(true)
    try {
      const { updated } = await bulkUpdateAthleteStatus(chosen.map((p) => p.id), status)
      toast.success(`${plural(updated, `${athlete} cambió`, `${athletes} cambiaron`)} de estado`)
      setOpen(false)
    } catch (err) {
      toast.error(errorText(err, 'No se pudo cambiar el estado. Inténtalo de nuevo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={show}>
        <UsersRound />
        Cambiar estado de varios
      </Button>

      <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next) }}>
        <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-lg" showCloseButton={!saving}>
          <DialogHeader>
            <DialogTitle>Cambiar estado de varios {athletes}</DialogTitle>
            <DialogDescription>A cada persona le llega un correo con el cambio, si el club tiene activo ese aviso.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-1.5">
            <Label htmlFor="bulk-status">Nuevo estado</Label>
            <select id="bulk-status" value={status} onChange={(e) => setStatus(e.target.value as Status)} disabled={saving} className="field w-full">
              {Object.entries(STATUSES).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">{effect}</p>
          </div>

          {!people ? (
            <p role="status" className="py-10 text-center text-muted-foreground">Cargando la lista…</p>
          ) : (
            <>
              <input
                type="search"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Buscar por nombre"
                aria-label="Buscar por nombre"
                autoComplete="off"
                className="field w-full shrink-0"
              />
              {shown.length > 0 ? (
                <CheckList
                  summary={plural(shown.length, athlete, athletes)}
                  items={shown.map((p) => ({ id: p.id, title: p.name, aside: p.status !== 'active' && <span className="text-xs text-muted-foreground">{STATUSES[p.status as Status]?.label}</span> }))}
                  selected={selected}
                  onChange={setSelected}
                  disabled={saving}
                />
              ) : (
                <p className="py-10 text-center text-muted-foreground">
                  {candidates.length > 0 ? 'Nadie coincide con ese nombre.' : 'Todos tienen ya ese estado.'}
                </p>
              )}
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button type="button" onClick={save} disabled={saving || chosen.length === 0}>
              {saving ? 'Guardando…' : chosen.length === 0 ? 'Elige al menos uno' : `${action}: ${plural(chosen.length, athlete, athletes)}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
