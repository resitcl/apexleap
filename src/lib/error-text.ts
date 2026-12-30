/** Mensajes que no son para quien usa la app: el genérico en inglés que pone Next en producción, los de validación y los del navegador sin conexión. */
const TECHNICAL = /Server Components render|^\s*[[{]|failed to fetch|load failed|networkerror|unexpected (token|end|response)/i

/** Texto del aviso cuando falla una acción del servidor: lo que ella explicó o, si no se entiende, `fallback`. */
export function errorText(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback
  // La página quedó abierta desde antes de publicar una versión nueva.
  if (/Server Action .* was not found/i.test(err.message)) return 'La app se actualizó. Recarga la página y vuelve a intentarlo.'
  return TECHNICAL.test(err.message) ? fallback : err.message
}
