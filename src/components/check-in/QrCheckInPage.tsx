import { cookies } from 'next/headers'
import { CheckInFailed, CheckInScreen } from '@/components/check-in/CheckInScreen'
import { HomeButton } from '@/components/check-in/HomeButton'
import { QrCheckIn } from '@/components/check-in/QrCheckIn'
import { auth } from '@/lib/auth'
import { googleHref } from '@/lib/auth/google'
import { openCheckIn, PEOPLE_COOKIE, readPeople, type CheckInCode } from '@/lib/attendance/check-in'

/** La pantalla del código, con quién es la persona ya resuelto: no espera a que cargue nada más para marcar. */
export async function QrCheckInPage({ code, path }: { code: CheckInCode; path: string }) {
  const info = await openCheckIn(code, readPeople((await cookies()).get(PEOPLE_COOKIE)?.value))
  const home = info ? info.home : (await auth()).userId ? '/dashboard' : null
  return (
    <CheckInScreen>
      {info
        ? <QrCheckIn code={code} place={info.place} needsLocation={info.needsLocation} signedIn={info.signedIn} google={googleHref(path, path)} people={info.people} />
        : <CheckInFailed message="Este código ya no sirve. Pide uno nuevo a la administración." />}
      {home && <HomeButton href={home} />}
    </CheckInScreen>
  )
}
