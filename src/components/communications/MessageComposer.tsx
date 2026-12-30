'use client'

import { useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Send } from 'lucide-react'
import { toast } from 'sonner'
import { VariableTextarea } from '@/components/ui/variable-textarea'
import { useShell } from '@/components/shell/shell-context'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/page-kit'
import { sendBulkMessage, type CommunicationsAthlete, type MessageTemplate } from '@/lib/actions/communications'
import { formatMoney, plural } from '@/lib/format'
import { AudiencePicker } from './AudiencePicker'
import { EVERYONE, isIncluded, toAudience } from './audience'
import { TemplatesDialog } from './TemplatesDialog'

/** Datos de cada persona que se completan al enviar (los reemplaza `sendBulkMessage`). */
const VARIABLES = {
  nombre: 'Nombre',
  nombre_completo: 'Nombre completo',
  plan: 'Plan',
  deuda: 'Deuda vencida',
  club: 'Academia o club',
}

/** El texto con los datos de una persona, igual que lo arma el servidor al enviarlo. */
function fill(text: string, person: CommunicationsAthlete, club: string): string {
  const values: Record<string, string> = {
    nombre: person.name.trim().split(/\s+/)[0],
    nombre_completo: person.name,
    plan: person.planName ?? '',
    deuda: formatMoney(Math.max(0, person.debt)),
    club,
  }
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => values[key] ?? '')
}

export function MessageComposer({ athletes, templates, plans, categories, person, people }: {
  athletes: CommunicationsAthlete[]
  templates: MessageTemplate[]
  plans: { id: string; name: string }[]
  categories: { id: string; name: string }[]
  /** «alumno» y «alumnos», según el deporte. */
  person: string
  people: string
}) {
  const router = useRouter()
  const { club } = useShell()
  const [audience, setAudience] = useState(EVERYONE)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)

  const chosen = athletes.filter((a) => isIncluded(audience, a))
  const reached = chosen.filter((a) => a.email?.trim())
  const unreached = chosen.filter((a) => !a.email?.trim())
  const count = plural(reached.length, person, people)
  const written = !!subject.trim() && !!body.trim()
  const withoutEmail = unreached.length > 0 &&
    `Sin correo, no lo ${unreached.length === 1 ? 'recibe' : 'reciben'}: ${unreached.slice(0, 3).map((a) => a.name).join(', ')}${unreached.length > 3 ? ` y ${unreached.length - 3} más` : ''}.`

  async function handleSend(e: MouseEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const result = await sendBulkMessage({ subject, body, audience: toAudience(audience) })
      if (result.sent > 0) {
        toast.success(`Mensaje enviado a ${plural(result.sent, person, people)}`, {
          description: result.failed > 0 ? `${plural(result.failed, 'correo no salió', 'correos no salieron')}.` : undefined,
        })
      } else {
        toast.error(result.failed > 0 ? 'No salió ningún correo. Inténtalo de nuevo en unos minutos.' : 'Nadie de los elegidos tiene correo')
      }
      router.refresh()
    } catch {
      // El envío va por partes: si se corta, algunos correos ya pueden haber salido.
      toast.error('El envío se interrumpió. Puede que a algunas personas sí les haya llegado.')
    } finally {
      setSending(false)
      setConfirming(false)
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-6">
        <Panel title="1. A quién" aside={<span className="text-muted-foreground tabular-nums">{plural(chosen.length, person, people)}</span>}>
          <AudiencePicker draft={audience} onChange={setAudience} athletes={athletes} plans={plans} categories={categories} people={people} />
        </Panel>

        <Panel
          title="2. Mensaje"
          aside={
            <TemplatesDialog
              templates={templates}
              subject={subject}
              body={body}
              onUse={(t) => { setSubject(t.subject); setBody(t.body) }}
            />
          }
        >
          <div className="grid gap-4">
            <label className="grid content-start gap-1.5">
              <span className="leading-none font-medium">Asunto</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ej.: cambio de horario esta semana" className="field w-full" />
            </label>
            <div className="grid gap-1.5">
              <label htmlFor="message-body" className="leading-none font-medium">Texto</label>
              <VariableTextarea
                id="message-body"
                rows={10}
                value={body}
                onChange={setBody}
                variables={VARIABLES}
                placeholder={'Hola {{nombre}},\n\nTe escribimos para…'}
              />
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="3. Revisar y enviar" className="lg:sticky lg:top-6">
        <div className="space-y-4">
          {written && reached.length > 0 ? (
            <div>
              <p className="mb-1.5 text-muted-foreground">Así le llega a {reached[0].name}</p>
              <div className="max-h-96 overflow-y-auto rounded-lg border px-4 py-3">
                <p className="font-medium break-words">{fill(subject, reached[0], club.name)}</p>
                <p className="mt-2 break-words whitespace-pre-wrap">{fill(body, reached[0], club.name)}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">
              {reached.length === 0
                ? 'Elige al menos a una persona con correo.'
                : 'Escribe el asunto y el texto para ver cómo queda.'}
            </p>
          )}
          {withoutEmail && <p className="text-muted-foreground">{withoutEmail}</p>}
          <Button type="button" className="w-full" disabled={!written || reached.length === 0} onClick={() => setConfirming(true)}>
            <Send />
            {reached.length > 0 ? `Enviar a ${count}` : 'Enviar'}
          </Button>
        </div>
      </Panel>

      <AlertDialog open={confirming} onOpenChange={(open) => { if (!open && !sending) setConfirming(false) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Enviar a {count}?</AlertDialogTitle>
            <AlertDialogDescription>
              «{subject.trim()}» sale ahora por correo y no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={sending} onClick={handleSend}>{sending ? 'Enviando…' : 'Enviar'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
