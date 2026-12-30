'use client'

import { useEffect, useState, type ComponentProps } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { DialogForm, FormDialog } from '@/components/ui/form-dialog'
import { clock, dayMonth } from '@/components/matches/match-info'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createRoster, getScheduledMatchesForRosterLinking, updateRoster } from '@/lib/actions/rosters'
import type { SportVocab } from '@/lib/sport-vocab'

export type LinkableMatch = {
  id: string
  opponent: string | null
  match_date: string
  match_time?: string | null
  location: string | null
}

export type EditableRoster = {
  id: string
  name: string
  match_date: string
  match_time?: string | null
  opponent: string | null
  venue: string | null
  competition_id: string | null
  linked_match_id: string | null
}

type CreateOptions = {
  /** Fecha de hoy en el club, YYYY-MM-DD. */
  today: string
  /** La competencia, si ya se sabe. Si no, se elige entre `competitions`. */
  competitionId?: string
  competitions?: { id: string; name: string }[]
  /** Los partidos que se pueden vincular. Si se omiten, se cargan todos los programados del club. */
  matches?: LinkableMatch[]
}

export function NewRosterButton({ vocab, variant, ...options }: CreateOptions & {
  vocab: SportVocab
  variant?: ComponentProps<typeof Button>['variant']
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const title = `Nueva ${vocab.roster.toLowerCase()}`
  return (
    <>
      <Button type="button" variant={variant} onClick={() => setOpen(true)}><Plus />{title}</Button>
      <FormDialog open={open} onClose={close} title={title}>
        <RosterForm {...options} vocab={vocab} onClose={close} />
      </FormDialog>
    </>
  )
}

export function EditRosterDialog({ roster, vocab, open, onClose }: {
  roster: EditableRoster
  vocab: SportVocab
  open: boolean
  onClose: () => void
}) {
  return (
    <FormDialog open={open} onClose={onClose} title={`Editar ${vocab.roster.toLowerCase()}`}>
      <RosterForm roster={roster} today={roster.match_date} vocab={vocab} onClose={onClose} />
    </FormDialog>
  )
}

function RosterForm({ roster, today, competitionId, competitions = [], matches: given, vocab, onClose }: CreateOptions & {
  roster?: EditableRoster
  vocab: SportVocab
  onClose: () => void
}) {
  const router = useRouter()
  const [loaded, setLoaded] = useState<LinkableMatch[]>([])
  const [competition, setCompetition] = useState(roster?.competition_id ?? competitionId ?? '')
  const [matchId, setMatchId] = useState(roster?.linked_match_id ?? '')
  const [form, setForm] = useState({
    name: roster?.name ?? '',
    date: roster?.match_date ?? today,
    time: clock(roster?.match_time),
    opponent: roster?.opponent ?? '',
    venue: roster?.venue ?? '',
  })
  const change = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }))

  const load = !given
  const rosterId = roster?.id
  useEffect(() => {
    if (!load) return
    getScheduledMatchesForRosterLinking({ rosterId }).then(setLoaded).catch(() => {
      toast.error('No se pudo cargar la lista de partidos. Cierra esta ventana y ábrela de nuevo.')
    })
  }, [load, rosterId])

  const matches = given ?? loaded
  const linked = roster?.linked_match_id
  const noun = vocab.roster.toLowerCase()

  function pickMatch(id: string) {
    setMatchId(id)
    const match = matches.find((m) => m.id === id)
    if (!match) return
    change({
      date: match.match_date,
      time: clock(match.match_time),
      opponent: match.opponent ?? '',
      venue: match.location ?? '',
      ...(!form.name && match.opponent && { name: `${vocab.roster} vs. ${match.opponent}` }),
    })
  }

  async function save() {
    const data = {
      competitionId: competition || null,
      name: form.name,
      matchDate: form.date,
      matchTime: form.time || null,
      opponent: form.opponent || null,
      venue: form.venue || null,
      // Solo si lo cambiaron: el vínculo actual puede no conocerse aquí, y mandar «Ninguno» lo borraría.
      matchId: matchId === (roster?.linked_match_id ?? '') ? undefined : matchId || null,
    }
    if (roster) await updateRoster({ rosterId: roster.id, ...data })
    else await createRoster(data)
    toast.success(`${vocab.roster} ${roster ? 'actualizada' : 'creada'}`)
    onClose()
    router.refresh()
  }

  return (
    <DialogForm
      run={save}
      failed={`No se pudo guardar la ${noun}. Inténtalo de nuevo.`}
      submit={roster ? 'Guardar' : `Crear ${noun}`}
      onCancel={onClose}
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 grid gap-1.5">
          <Label htmlFor="roster-match">Partido</Label>
          <select id="roster-match" value={matchId} onChange={(e) => pickMatch(e.target.value)} className="field w-full">
            <option value="">Ninguno</option>
            {linked && !matches.some((m) => m.id === linked) && <option value={linked}>El que tiene ahora</option>}
            {matches.map((m) => <option key={m.id} value={m.id}>vs. {m.opponent ?? 'rival por definir'}, {dayMonth(m.match_date)}</option>)}
          </select>
          <p className="text-xs text-muted-foreground">Al elegirlo se completan la fecha, la hora, el rival y el lugar.</p>
        </div>

        <div className="col-span-2 grid gap-1.5">
          <Label htmlFor="roster-name">Nombre</Label>
          <Input id="roster-name" required value={form.name} onChange={(e) => change({ name: e.target.value })} placeholder={`${vocab.roster} de la semifinal`} />
        </div>

        {!roster && competitions.length > 0 && (
          <div className="col-span-2 grid gap-1.5">
            <Label htmlFor="roster-competition">{vocab.competition}</Label>
            <select id="roster-competition" value={competition} onChange={(e) => setCompetition(e.target.value)} className="field w-full">
              <option value="">Amistoso</option>
              {competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}

        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="roster-date">Fecha</Label>
          <Input id="roster-date" type="date" required value={form.date} onChange={(e) => change({ date: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="roster-time">Hora (opcional)</Label>
          <Input id="roster-time" type="time" value={form.time} onChange={(e) => change({ time: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="roster-opponent">Rival (opcional)</Label>
          <Input id="roster-opponent" value={form.opponent} onChange={(e) => change({ opponent: e.target.value })} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="roster-venue">Lugar (opcional)</Label>
          <Input id="roster-venue" value={form.venue} onChange={(e) => change({ venue: e.target.value })} />
        </div>
      </div>
    </DialogForm>
  )
}
