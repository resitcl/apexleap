'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { CheckInDone, CheckInFailed, CheckInHeading, CheckInScreen, CheckInWorking, DocumentForm } from '@/components/check-in/CheckInScreen'
import { sendCheckIn, type CheckInResult } from '@/components/check-in/send'
import { Button } from '@/components/ui/button'
import { currentPosition, geolocationErrorMessage } from '@/lib/attendance/geolocationClient'

type ClassToday = { id: string; name: string; start_time: string; end_time: string }
type Venue = { venueName: string; clubName: string; sessions: ClassToday[]; requiresGeolocation: boolean }
type State = { step: 'identify' } | { step: 'working'; message: string } | CheckInResult

const hours = (c: ClassToday) => `${c.start_time.slice(0, 5)} a ${c.end_time.slice(0, 5)}`

export default function VenueCheckInPage() {
  const venueId = useParams().venueId as string
  const [venue, setVenue] = useState<Venue | null>(null)
  const [state, setState] = useState<State>({ step: 'working', message: 'Cargando…' })
  const [document, setDocument] = useState('')
  const [chosen, setChosen] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/venues/${venueId}/check-in-info`)
      const data = await res.json()
      if (!res.ok) {
        setState({ step: 'failed', message: data.error ?? 'No encontramos esta sede.' })
        return
      }
      const classes: ClassToday[] = data.sessions ?? []
      setVenue({ venueName: data.venueName, clubName: data.clubName, sessions: classes, requiresGeolocation: Boolean(data.requiresGeolocation) })
      if (classes.length === 1) setChosen(classes[0].id)
      setState({ step: 'identify' })
    } catch {
      setState({ step: 'failed', message: 'Revisa tu conexión a internet e inténtalo de nuevo.' })
    }
  }, [venueId])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function checkIn() {
    setState({ step: 'working', message: 'Verificando tu ubicación…' })
    let position: { lat: number; lng: number } | null = null
    try {
      position = await currentPosition(8000)
    } catch (err) {
      if (venue?.requiresGeolocation) {
        setState({ step: 'failed', message: geolocationErrorMessage(err) })
        return
      }
    }
    setState({ step: 'working', message: 'Registrando tu asistencia…' })
    setState(await sendCheckIn('/api/attendance/check-in/venue', { venueId, scheduleId: chosen, documentNumber: document.trim(), ...position }))
  }

  function retry() {
    if (venue) {
      setState({ step: 'identify' })
      return
    }
    setState({ step: 'working', message: 'Cargando…' })
    void load()
  }

  function next() {
    setDocument('')
    setState({ step: 'identify' })
  }

  const classes = venue?.sessions ?? []

  return (
    <CheckInScreen>
      {state.step === 'working' && <CheckInWorking message={state.message} />}
      {state.step === 'failed' && <CheckInFailed message={state.message} onRetry={retry} />}
      {state.step === 'done' && (
        <CheckInDone
          name={state.name}
          already={state.already}
          details={[state.time, classes.find((c) => c.id === chosen)?.name, venue?.venueName]}
          action={<Button type="button" variant="outline" onClick={next} className="h-11">Marcar a otra persona</Button>}
        />
      )}
      {state.step === 'identify' && venue && (
        <>
          <CheckInHeading>{venue.clubName}, {venue.venueName}</CheckInHeading>
          {classes.length === 0 ? (
            <div className="mt-6 rounded-xl border px-4 py-6 text-center">
              <p className="font-medium">No quedan clases hoy en esta sede</p>
              <p className="text-muted-foreground">Si viniste a una, avísale a quien la hizo.</p>
            </div>
          ) : (
            <DocumentForm value={document} onChange={setDocument} onSubmit={checkIn} autoFocus={classes.length === 1}>
              <fieldset className="min-w-0">
                <legend className="mb-1.5 font-medium">{classes.length > 1 ? '¿A qué clase vienes?' : 'Clase'}</legend>
                <div className="overflow-hidden rounded-xl border bg-card">
                  {classes.map((c) => (
                    <label key={c.id} className="flex min-h-11 items-center gap-3 border-row px-4 py-2.5 not-first:border-t has-focus-visible:bg-accent">
                      {classes.length > 1 && (
                        <input type="radio" name="class" required checked={chosen === c.id} onChange={() => setChosen(c.id)} className="size-4 shrink-0 accent-primary" />
                      )}
                      <span className="min-w-0 flex-1 font-medium">{c.name}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">{hours(c)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </DocumentForm>
          )}
        </>
      )}
    </CheckInScreen>
  )
}
