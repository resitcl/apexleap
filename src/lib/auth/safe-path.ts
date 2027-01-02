/** Una ruta de esta misma app. Cualquier otra cosa, como la dirección de otro sitio, se cambia por `fallback`. */
export function safePath(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return fallback
  try {
    const url = new URL(value, 'https://app.invalid')
    return url.origin === 'https://app.invalid' ? url.pathname + url.search : fallback
  } catch {
    return fallback
  }
}
