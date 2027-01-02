'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { SignIn, useAuth } from '@clerk/nextjs'
import { ChevronRight } from 'lucide-react'
import { CheckInDone, CheckInFailed, CheckInHeading, CheckInWorking, DocumentForm } from '@/components/check-in/CheckInScreen'
import { sendCheckIn, type CheckInDoneResult, type ClassOption } from '@/components/check-in/send'
import { AuthFallback } from '@/components/tenant/AuthFallback'
import { Button } from '@/components/ui/button'
import { currentPosition, geolocationErrorMessage, isLocationDenied, type Position } from '@/lib/attendance/geolocationClient'
import type { CheckInCode, CheckInPerson } from '@/lib/attendance/check-in'

type Who = { person?: string; document?: string }
type Class = { scheduleId?: string; replaces?: string }
type State =
  | { step: 'who' }
  | { step: 'account' }
  | { step: 'working'; message: string; hint?: string }
  | { step: 'failed'; message: string; who: Who; chosen: Class; reload?: boolean }
  | CheckInDoneResult

/** Una ubicación recién obtenida sirve para marcar al hermano o cambiar de clase sin volver a pedirla. */
const POSITION_MS = 120_000

const hours = (c: ClassOption) => `${c.start_time.slice(0, 5)} a ${c.end_time.slice(0, 5)}`

/** Filas grandes para elegir con el dedo: a quién marcar o a qué clase vino. */
function Choices({ items, onPick }: { items: { id: string; title: string; detail?: string }[]; onPick: (id: string) => void }) {
  return (
    <ul className="sheet overflow-hidden text-left">
      {items.map(({ id, title, detail }) => (
        <li key={id} className="border-row not-first:border-t">
          <button type="button" onClick={() => onPick(id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent">
            <span className="min-w-0 flex-1 text-base font-medium break-words">{title}</span>
            {detail && <span className="shrink-0 text-muted-foreground tabular-nums">{detail}</span>}
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * Lo que abre el código de la sede. Si en este celular solo marca una persona, queda marcada sin tocar nada; la primera
 * vez escribe su RUT.
 */
export function QrCheckIn({ code, place, needsLocation, signedIn, people: known }: {
  code: CheckInCode
  place: string
  needsLocation: boolean
  signedIn: boolean
  /** Quienes ya han marcado desde este celular, con la cuenta iniciada primero. */
  people: CheckInPerson[]
}) {
  const path = usePathname()
  const { isSignedIn } = useAuth()
  const [people, setPeople] = useState(known)
  // Fijo desde que se abre: si después se marca a alguien más, no hay que volver a marcar sola.
  const [only] = useState(() => (known.length === 1 ? known[0].id : null))
  const [state, setState] = useState<State>(only ? { step: 'working', message: 'Un momento…' } : { step: 'who' })
  const [document, setDocument] = useState('')
  const [choosingClass, setChoosingClass] = useState(false)
  const measured = useRef<{ at: number; position: Position } | null>(null)

  /** La última no sirvió, quizás por la distancia: el próximo intento tiene que medir de nuevo. */
  const stale = useRef(false)

  const mark = useCallback(async (who: Who, chosen: Class = {}) => {
    setChoosingClass(false)
    let position = measured.current && Date.now() - measured.current.at < POSITION_MS ? measured.current.position : undefined
    if (needsLocation && !position) {
      setState({ step: 'working', message: 'Verificando que estás en la sede…', hint: 'Si el celular te pide permiso para usar tu ubicación, acéptalo.' })
      try {
        position = await currentPosition(8000, stale.current)
        measured.current = { at: Date.now(), position }
      } catch (err) {
        setState({ step: 'failed', message: geolocationErrorMessage(err), who, chosen, reload: isLocationDenied(err) })
        return
      }
    }
    setState({ step: 'working', message: 'Registrando tu asistencia…' })
    const result = await sendCheckIn('/api/attendance/check-in/qr', { code, ...who, ...chosen, position })
    if (result.step === 'done') {
      const { person, name } = result
      if (person) setPeople((prev) => [{ id: person, name }, ...prev.filter(({ id }) => id !== person)])
      stale.current = false
      setDocument('')
      setState(result)
    } else {
      measured.current = null
      stale.current = true
      setState({ ...result, who, chosen })
    }
  }, [code, needsLocation])

  // Ya se sabe quién es: escaneó el código para marcar, no hay nada más que preguntarle.
  useEffect(() => {
    if (!only) return
    const timer = window.setTimeout(() => void mark({ person: only }), 0)
    return () => window.clearTimeout(timer)
  }, [only, mark])

  const waitingAccount = state.step === 'account' && isSignedIn
  useEffect(() => {
    if (!waitingAccount) return
    const timer = window.setTimeout(() => void mark({}), 0)
    return () => window.clearTimeout(timer)
  }, [waitingAccount, mark])

  if (state.step === 'working') return <CheckInWorking message={state.message} hint={state.hint} />

  if (state.step === 'failed') {
    const { who, chosen } = state
    // Un RUT mal escrito se corrige: se vuelve al formulario con lo que había puesto.
    const retry = () => (who.person ? void mark(who, chosen) : setState({ step: 'who' }))
    return (
      <>
        <CheckInFailed message={state.message} onRetry={state.reload ? () => window.location.reload() : retry} />
        {who.person && !state.reload && (
          <div className="mt-2 flex justify-center">
            <Button type="button" variant="ghost" onClick={() => setState({ step: 'who' })} className="h-11">Marcar a otra persona</Button>
          </div>
        )}
      </>
    )
  }

  if (state.step === 'account') {
    return (
      <>
        <CheckInHeading>Entra una vez: este celular te recordará.</CheckInHeading>
        <div className="mt-6 flex justify-center">
          <SignIn
            routing="hash"
            fallback={<AuthFallback />}
            forceRedirectUrl={path}
            fallbackRedirectUrl={path}
            // Aquí no se crean cuentas: para marcar asistencia hay que estar inscrito.
            appearance={{ elements: { footerAction: { display: 'none' } } }}
          />
        </div>
        <div className="mt-4 flex justify-center">
          <Button type="button" variant="ghost" onClick={() => setState({ step: 'who' })} className="h-11">Marcar con mi RUT</Button>
        </div>
      </>
    )
  }

  if (state.step === 'done') {
    const { person, already, attendanceId, others } = state
    return (
      <CheckInDone
        name={state.name}
        already={already}
        details={[state.time, state.className, state.venue]}
        progress={state.progress}
        action={
          <div className="flex w-full flex-col items-stretch gap-2">
            {choosingClass ? (
              <Choices
                items={others.map((c) => ({ id: c.id, title: c.name, detail: hours(c) }))}
                onPick={(scheduleId) => void mark({ person }, { scheduleId, replaces: already ? undefined : attendanceId })}
              />
            ) : (
              person && others.length > 0 && (
                <Button type="button" variant="outline" onClick={() => setChoosingClass(true)} className="h-11">
                  {already ? 'Marcar otra clase' : 'Vine a otra clase'}
                </Button>
              )
            )}
            <Button type="button" variant="ghost" onClick={() => setState({ step: 'who' })} className="h-11">Marcar a otra persona</Button>
          </div>
        }
      />
    )
  }

  return (
    <>
      <CheckInHeading>{place}</CheckInHeading>
      {people.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-1.5 font-medium">¿Quién llegó?</h2>
          <Choices items={people.map(({ id, name }) => ({ id, title: name }))} onPick={(person) => void mark({ person })} />
        </div>
      )}
      <DocumentForm
        value={document}
        onChange={setDocument}
        onSubmit={() => void mark({ document: document.trim() })}
        autoFocus={people.length === 0}
        label={people.length > 0 ? 'Otra persona: RUT o documento' : undefined}
        hint="Solo la primera vez. Después basta con escanear."
      />
      {!signedIn && !isSignedIn && (
        <div className="mt-2 flex justify-center">
          <Button type="button" variant="ghost" onClick={() => setState({ step: 'account' })} className="h-11">Entrar con mi cuenta</Button>
        </div>
      )}
    </>
  )
}
