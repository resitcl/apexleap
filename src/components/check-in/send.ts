export interface ClassOption { id: string; name: string; start_time: string; end_time: string }

export interface CheckInDoneResult {
  step: 'done'
  name: string
  /** Ya la había registrado antes: no es una falla. */
  already: boolean
  /** Cuándo se registró. Si ya estaba, no se sabe a qué hora fue. */
  time?: string
  venue?: string
  className?: string
  /** «Te faltan 12 clases para tu tercer grado», donde está definido. */
  progress?: string
  person?: string
  attendanceId?: string
  /** Las demás clases de hoy, por si vino a otra. */
  others: ClassOption[]
}
export type CheckInResult = CheckInDoneResult | { step: 'failed'; message: string }

/** Manda la asistencia y traduce la respuesta a lo que se muestra. */
export async function sendCheckIn(url: string, body: Record<string, unknown>): Promise<CheckInResult> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    // Con 409 y el nombre, la asistencia ya estaba: no es una falla.
    const already = data.already === true || (res.status === 409 && !!data.athleteName)
    if (!res.ok && !already) return { step: 'failed', message: data.error ?? 'Inténtalo de nuevo o avisa a la administración.' }
    return {
      step: 'done',
      name: data.athleteName ?? '',
      already,
      time: already ? undefined : new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      venue: data.venueName ?? undefined,
      className: data.scheduleName ?? undefined,
      progress: data.progress ?? undefined,
      person: data.person ?? undefined,
      attendanceId: data.attendanceId ?? undefined,
      others: data.others ?? [],
    }
  } catch {
    return { step: 'failed', message: 'Revisa tu conexión a internet e inténtalo de nuevo.' }
  }
}
