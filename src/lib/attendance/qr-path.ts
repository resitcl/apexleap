/**
 * La pantalla que abre un código de asistencia, o `null` si el código es de otra cosa. Solo importa la ruta: el código
 * se puede haber impreso con otra dirección de la misma app, y nunca se sale de ella.
 */
export function checkInPath(text: string): string | null {
  try {
    const path = new URL(text.trim()).pathname.replace(/\/$/, '')
    return /^\/check-in\/(v|venue)\/[\w-]{1,100}$/.test(path) ? path : null
  } catch {
    return null
  }
}
