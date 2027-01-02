/**
 * Mensaje legible ante fallos de la Geolocation API (solo navegador).
 */
export function geolocationErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message === 'no-geo') {
    return 'Este navegador no entrega tu ubicación. Prueba con otro.'
  }
  const geo = err as Partial<GeolocationPositionError> | null
  if (geo && typeof geo.code === 'number') {
    if (geo.code === 1) {
      return 'Falta tu permiso para ver la ubicación. Toca «Intentar de nuevo» y elige «Permitir». Si no te pregunta, actívala en los ajustes del celular.'
    }
    if (geo.code === 2) {
      return 'No pudimos saber dónde estás. Activa la ubicación del celular e inténtalo de nuevo.'
    }
    if (geo.code === 3) {
      return 'Tu ubicación tardó demasiado en llegar. Inténtalo de nuevo.'
    }
  }
  return 'No pudimos saber dónde estás. Inténtalo de nuevo.'
}

export interface Position {
  lat: number
  lng: number
  /** Cuántos metros puede estar equivocada. Bajo techo suelen ser varias decenas. */
  accuracy: number
}

const askPosition = (options: PositionOptions) =>
  new Promise<Position>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('no-geo'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      reject,
      options,
    )
  })

/** La persona (o el celular) no da permiso. El navegador no vuelve a preguntar hasta que se recarga la página. */
export const isLocationDenied = (err: unknown) => (err as Partial<GeolocationPositionError> | null)?.code === 1

/**
 * Dónde está el aparato. Primero con el GPS; si no llega a tiempo, como pasa bajo techo, con la ubicación aproximada.
 * Con `fresh` se mide de nuevo, sin aprovechar una reciente. Falla si la persona no da permiso o si no llega ninguna.
 */
export async function currentPosition(timeout: number, fresh = false): Promise<Position> {
  try {
    return await askPosition({ timeout, maximumAge: fresh ? 0 : 15_000, enableHighAccuracy: true })
  } catch (err) {
    if (isLocationDenied(err) || (err instanceof Error && err.message === 'no-geo')) throw err
    return askPosition({ timeout: 6000, maximumAge: fresh ? 0 : 60_000, enableHighAccuracy: false })
  }
}
