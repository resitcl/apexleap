export type CheckInResult =
  | {
      step: 'done'
      name: string
      already: boolean
      /** Cuándo se registró. Si ya estaba, no se sabe a qué hora fue. */
      time?: string
      venue?: string
      className?: string
      /** «Te faltan 12 clases para tu tercer grado», donde el club lo tiene definido. */
      progress?: string
    }
  | { step: 'failed'; message: string }
  | { step: 'need_login' }

/** Manda la asistencia y traduce la respuesta a lo que se muestra. */
export async function sendCheckIn(url: string, body: Record<string, unknown>): Promise<CheckInResult> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (data.error === 'not_authenticated') return { step: 'need_login' }
    // Con 409 y el nombre, la asistencia ya estaba: no es una falla.
    const already = res.status === 409 && !!data.athleteName
    if (!res.ok && !already) return { step: 'failed', message: data.error ?? 'Inténtalo de nuevo o avisa a la administración.' }
    return {
      step: 'done',
      name: data.athleteName ?? '',
      already,
      time: already ? undefined : new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      venue: data.venueName ?? undefined,
      className: data.scheduleName ?? undefined,
      progress: data.progress ?? undefined,
    }
  } catch {
    return { step: 'failed', message: 'Revisa tu conexión a internet e inténtalo de nuevo.' }
  }
}
