'use client'

import { Fragment, useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction } from 'react'
import { ChartColumn, ImageUp } from 'lucide-react'
import { toast } from 'sonner'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { ScoreFields } from '@/components/matches/MatchFields'
import { MATCH_STATUSES, matchScore, shortDate } from '@/components/matches/match-info'
import { getCols, statName, type StatCol } from '@/components/matches/match-stats'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { updateMatch, upsertPlayerStats } from '@/lib/actions/matches'
import { cn } from '@/lib/utils'

type Person = { id: string; name: string }

type Match = {
  id: string
  opponent: string | null
  match_date: string
  is_home: boolean
  home_score: number | null
  away_score: number | null
  status: string
}

export type MatchEvent = { athlete_id: string | null; event_type: string; event_value: number }

type Props = {
  match: Match
  competitionId: string | null
  sport: string | null
  athletes: Person[]
  /** Los citados al partido: van primero en la tabla. */
  calledIds: string[]
  initialEvents: MatchEvent[]
}

/** Lo anotado a cada persona, por tipo de estadística. */
type StatsMap = Record<string, Record<string, number>>

function buildInitialStats(events: MatchEvent[]): StatsMap {
  const map: StatsMap = {}
  for (const ev of events) {
    if (!ev.athlete_id) continue
    const own = (map[ev.athlete_id] ??= {})
    own[ev.event_type] = (own[ev.event_type] ?? 0) + Number(ev.event_value)
  }
  return map
}

export function MatchStatsEditor(props: Props) {
  const { match, initialEvents } = props
  const [open, setOpen] = useState(false)
  // Vive fuera de la ventana: cerrarla sin querer no borra lo anotado.
  const [stats, setStats] = useState(() => buildInitialStats(initialEvents))
  const close = () => setOpen(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}><ChartColumn />Marcador y estadísticas</Button>
      <FormDialog
        open={open}
        onClose={close}
        title="Marcador y estadísticas"
        description={`vs. ${match.opponent ?? 'rival por definir'}, ${shortDate(match.match_date)}`}
        className="sm:max-w-3xl"
      >
        <Editor {...props} stats={stats} setStats={setStats} onClose={close} />
      </FormDialog>
    </>
  )
}

type EditorProps = Props & {
  stats: StatsMap
  setStats: Dispatch<SetStateAction<StatsMap>>
  onClose: () => void
}

function Editor(props: EditorProps) {
  const { match, competitionId, onClose } = props
  const saved = matchScore(match)
  const [view, setView] = useState<'score' | 'stats'>(saved ? 'stats' : 'score')
  const [ours, theirs] = match.is_home ? [match.home_score, match.away_score] : [match.away_score, match.home_score]
  const [score, setScore] = useState({ ours: String(ours ?? ''), theirs: String(theirs ?? ''), status: match.status })

  async function saveScore() {
    const [us, them] = [score.ours, score.theirs].map((v) => (v !== '' ? Number(v) : null))
    await updateMatch(match.id, competitionId, {
      home_score: match.is_home ? us : them,
      away_score: match.is_home ? them : us,
      status: score.status,
    })
    toast.success('Marcador guardado')
  }

  return (
    <>
      <div role="group" aria-label="Qué anotar" className="mx-5 mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {([['score', 'Marcador'], ['stats', 'Estadísticas']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => setView(value)}
            className={cn(
              'h-9 rounded-md font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-7',
              view === value ? 'bg-background shadow-xs' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'score' ? (
        <DialogForm
          key="score"
          run={saveScore}
          failed="No se pudo guardar el marcador. Inténtalo de nuevo."
          submit="Guardar marcador"
          cancel="Cerrar"
          onCancel={onClose}
        >
          <div className="grid grid-cols-2 gap-4">
            <ScoreFields ours={score.ours} theirs={score.theirs} onChange={(patch) => setScore((prev) => ({ ...prev, ...patch }))} />
            <div className="col-span-2 grid gap-1.5">
              <Label htmlFor="score-status">Estado</Label>
              <select id="score-status" value={score.status} onChange={(e) => setScore((prev) => ({ ...prev, status: e.target.value }))} className="field w-full">
                {MATCH_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </div>
        </DialogForm>
      ) : <StatsForm key="stats" {...props} />}
    </>
  )
}

function StatsForm({ match, competitionId, sport, athletes, calledIds, stats, setStats, onClose }: EditorProps) {
  const cols = getCols(sport)

  async function saveStats() {
    const rows = Object.entries(stats).flatMap(([athlete_id, own]) =>
      Object.entries(own)
        .filter(([, value]) => value > 0)
        .map(([event_type, event_value]) => ({ athlete_id, event_type, event_value, team: 'home' })),
    )
    await upsertPlayerStats(match.id, competitionId, rows)
    toast.success('Estadísticas guardadas')
  }

  const setStat = (athleteId: string, key: string, value: string) => setStats((prev) => ({
    ...prev,
    [athleteId]: { ...prev[athleteId], [key]: Math.max(0, parseInt(value) || 0) },
  }))

  const called = athletes.filter((a) => calledIds.includes(a.id))
  const others = athletes.filter((a) => !calledIds.includes(a.id))
  const groups = [{ title: 'Citados', people: called }, { title: called.length ? 'Los demás' : '', people: others }]

  return (
    <DialogForm
      run={saveStats}
      failed="No se pudieron guardar las estadísticas. Inténtalo de nuevo."
      submit="Guardar estadísticas"
      cancel="Cerrar"
      onCancel={onClose}
      disabled={!athletes.length}
    >
      {athletes.length === 0 ? <p className="text-muted-foreground">Todavía no hay fichas activas en el club.</p> : (
        <>
          <ImageImport athletes={athletes} cols={cols} sport={sport} setStats={setStats} />
          <div className="-mx-5 overflow-x-auto border-y">
            <table className="w-full">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th scope="col" className="sticky left-0 bg-background bg-clip-padding py-2 pr-3 pl-5 text-left font-medium">Nombre</th>
                  {cols.map((c) => (
                    <th key={c.key} scope="col" className="px-1 py-2 text-center font-medium"><abbr title={statName(c.key)} className="no-underline">{c.abbr}</abbr></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map(({ title, people }) => people.length > 0 && (
                  <Fragment key={title}>
                    {title && (
                      <tr className="border-t border-row">
                        <th scope="colgroup" colSpan={cols.length + 1} className="px-5 pt-3 pb-1 text-left text-xs font-medium text-muted-foreground">{title}</th>
                      </tr>
                    )}
                    {people.map((a) => (
                      <tr key={a.id} className="border-t border-row">
                        <th scope="row" className="sticky left-0 max-w-36 truncate bg-background bg-clip-padding py-1 pr-3 pl-5 text-left font-medium sm:max-w-52">{a.name}</th>
                        {cols.map((c) => (
                          <td key={c.key} className="px-1 py-1 text-center">
                            <input
                              type="number"
                              min={0}
                              max={99}
                              inputMode="numeric"
                              aria-label={`${statName(c.key)} de ${a.name}`}
                              value={stats[a.id]?.[c.key] || ''}
                              onChange={(e) => setStat(a.id, c.key, e.target.value)}
                              className="field w-14 px-1 text-center"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {cols.map((c) => `${c.abbr}: ${statName(c.key).toLowerCase()}`).join(', ')}.
          </p>
        </>
      )}
    </DialogForm>
  )
}

type ImageResult = {
  matched: { athlete_id: string; name: string; stats: Record<string, number> }[]
  unmatched: string[]
  notes?: string
}

/** Lee las estadísticas desde la foto de una planilla. Nada se anota hasta pasarlo a la tabla. */
function ImageImport({ athletes, cols, sport, setStats }: {
  athletes: Person[]
  cols: StatCol[]
  sport: string | null
  setStats: Dispatch<SetStateAction<StatsMap>>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [result, setResult] = useState<ImageResult | null>(null)
  const [error, setError] = useState('')

  async function read(e: ChangeEvent<HTMLInputElement>) {
    const field = e.target
    const file = field.files?.[0]
    if (!file) return
    setReading(true)
    setError('')
    setResult(null)
    try {
      const imageBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const res = await fetch('/api/stats/import-from-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, athletes, statCols: cols, sport }),
      })
      if (res.status === 413) {
        setError('La imagen es muy pesada. Prueba con una de menor tamaño.')
      } else {
        const data = await res.json()
        if (!res.ok || data.error) throw new Error(data.error)
        setResult(data)
      }
    } catch {
      setError('No se pudo leer la imagen. Prueba con una más nítida o anota los datos a mano.')
    }
    setReading(false)
    field.value = ''
  }

  function apply(rows: ImageResult['matched']) {
    setStats((prev) => {
      const next = { ...prev }
      for (const row of rows) next[row.athlete_id] = { ...next[row.athlete_id], ...row.stats }
      return next
    })
    setResult(null)
  }

  return (
    <div className="mb-4">
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={read} />
      {!result && (
        <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => input.current?.click()} className="max-md:h-11">
          <ImageUp />{reading ? 'Leyendo la imagen…' : 'Leer desde una imagen'}
        </Button>
      )}
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
      {result && (
        <div className="rounded-xl bg-muted p-4">
          <p className="font-medium">
            {result.matched.length ? `Se reconoció a ${result.matched.map((r) => r.name).join(', ')}.` : 'No se reconoció a nadie en la imagen.'}
          </p>
          {result.unmatched.length > 0 && <p className="mt-1 text-muted-foreground">Sin ficha en el club: {result.unmatched.join(', ')}.</p>}
          {result.notes && <p className="mt-1 text-muted-foreground">{result.notes}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {result.matched.length > 0 && <Button type="button" size="sm" onClick={() => apply(result.matched)} className="max-md:h-11">Pasar a la tabla</Button>}
            <Button type="button" variant="outline" size="sm" onClick={() => setResult(null)} className="max-md:h-11">Descartar</Button>
          </div>
        </div>
      )}
    </div>
  )
}
