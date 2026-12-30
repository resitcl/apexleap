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
      return 'El navegador no tiene permiso para ver tu ubicación. Actívalo en los ajustes del celular e inténtalo de nuevo.'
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

/** La ubicación precisa del aparato. Falla si la persona no da permiso o si no llega a tiempo. */
export function currentPosition(timeout: number): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('no-geo'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      reject,
      { timeout, maximumAge: 0, enableHighAccuracy: true },
    )
  })
}
