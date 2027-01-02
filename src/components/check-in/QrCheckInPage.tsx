import { cookies } from 'next/headers'
import { CheckInFailed, CheckInScreen } from '@/components/check-in/CheckInScreen'
import { QrCheckIn } from '@/components/check-in/QrCheckIn'
import { googleHref } from '@/lib/auth/google'
import { openCheckIn, PEOPLE_COOKIE, readPeople, type CheckInCode } from '@/lib/attendance/check-in'

/** La pantalla del código, con quién es la persona ya resuelto: no espera a que cargue nada más para marcar. */
export async function QrCheckInPage({ code, path }: { code: CheckInCode; path: string }) {
  const info = await openCheckIn(code, readPeople((await cookies()).get(PEOPLE_COOKIE)?.value))
  return (
    <CheckInScreen>
      {info ? <QrCheckIn code={code} {...info} google={googleHref(path, path)} /> : <CheckInFailed message="Este código ya no sirve. Pide uno nuevo a la administración." />}
    </CheckInScreen>
  )
}
