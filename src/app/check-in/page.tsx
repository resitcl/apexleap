'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckInDone, CheckInFailed, CheckInHeading, CheckInScreen, CheckInWorking, DocumentForm } from '@/components/check-in/CheckInScreen'
import { sendCheckIn, type CheckInResult } from '@/components/check-in/send'
import { currentPosition } from '@/lib/attendance/geolocationClient'

type State = { step: 'identify' } | { step: 'working'; message: string } | CheckInResult

function CheckIn() {
  const token = useSearchParams().get('token')
  const [state, setState] = useState<State>({ step: 'identify' })
  const [document, setDocument] = useState('')

  if (!token) return <CheckInFailed message="Este código ya no sirve. Pide uno nuevo a tu entrenador." />

  async function checkIn() {
    setState({ step: 'working', message: 'Verificando tu ubicación…' })
    // Aquí la ubicación es solo un dato más: sin ella se registra igual.
    const position = await currentPosition(8000).catch(() => null)
    setState({ step: 'working', message: 'Registrando tu asistencia…' })
    setState(await sendCheckIn('/api/attendance/check-in', { token, documentNumber: document.trim(), ...position }))
  }

  if (state.step === 'working') return <CheckInWorking message={state.message} />
  if (state.step === 'done') return <CheckInDone name={state.name} already={state.already} details={[state.time]} />
  if (state.step === 'failed') return <CheckInFailed message={state.message} onRetry={() => setState({ step: 'identify' })} />
  return (
    <>
      <CheckInHeading />
      <DocumentForm value={document} onChange={setDocument} onSubmit={checkIn} autoFocus />
    </>
  )
}

export default function CheckInPage() {
  return (
    <CheckInScreen>
      <Suspense fallback={<CheckInWorking message="Cargando…" />}>
        <CheckIn />
      </Suspense>
    </CheckInScreen>
  )
}
