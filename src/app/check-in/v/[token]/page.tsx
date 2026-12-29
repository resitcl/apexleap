'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { SignIn, useAuth } from '@clerk/nextjs'
import { CheckInDone, CheckInFailed, CheckInHeading, CheckInScreen, CheckInWorking } from '@/components/check-in/CheckInScreen'
import { sendCheckIn, type CheckInResult } from '@/components/check-in/send'
import { currentPosition, geolocationErrorMessage } from '@/lib/attendance/geolocationClient'

type State = { step: 'loading' } | { step: 'locating' } | { step: 'submitting' } | CheckInResult

export default function QRCheckInPage() {
  const qrToken = useParams().token as string
  const { isLoaded, isSignedIn } = useAuth()
  const [state, setState] = useState<State>({ step: 'loading' })

  const checkIn = useCallback(async () => {
    setState({ step: 'locating' })
    let position: { lat: number; lng: number }
    try {
      position = await currentPosition(10000)
    } catch (err) {
      setState({ step: 'failed', message: geolocationErrorMessage(err) })
      return
    }
    setState({ step: 'submitting' })
    setState(await sendCheckIn('/api/attendance/check-in/qr', { qrToken, ...position }))
  }, [qrToken])

  // Con la sesión iniciada se marca sola: la persona ya escaneó el código para eso.
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return
    const timer = window.setTimeout(() => void checkIn(), 0)
    return () => window.clearTimeout(timer)
  }, [isLoaded, isSignedIn, checkIn])

  const shown: State = !isLoaded ? { step: 'loading' } : !isSignedIn ? { step: 'need_login' } : state

  return (
    <CheckInScreen>
      {shown.step === 'loading' && <CheckInWorking message="Cargando…" />}
      {shown.step === 'locating' && (
        <CheckInWorking message="Verificando tu ubicación…" hint="Si el navegador te pide permiso para usarla, acéptalo." />
      )}
      {shown.step === 'submitting' && <CheckInWorking message="Registrando tu asistencia…" />}
      {shown.step === 'need_login' && (
        <>
          <CheckInHeading>Entra con tu cuenta del club para marcar que viniste.</CheckInHeading>
          <div className="mt-6 flex justify-center">
            <SignIn
              routing="hash"
              forceRedirectUrl={`/check-in/v/${qrToken}`}
              fallbackRedirectUrl={`/check-in/v/${qrToken}`}
              // Aquí no se crean cuentas: para marcar asistencia hay que estar inscrito en el club.
              appearance={{ elements: { footerAction: { display: 'none' } } }}
            />
          </div>
        </>
      )}
      {shown.step === 'done' && <CheckInDone name={shown.name} already={shown.already} details={[shown.time, shown.className, shown.venue]} />}
      {shown.step === 'failed' && <CheckInFailed message={shown.message} onRetry={checkIn} />}
    </CheckInScreen>
  )
}
