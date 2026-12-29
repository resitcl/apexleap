/** Mensajes que no son para quien usa la app: el genérico en inglés que pone Next en producción, los de validación y los del navegador sin conexión. */
const TECHNICAL = /Server Components render|^\s*[[{]|failed to fetch|load failed|networkerror|unexpected (token|end)/i

/** Texto del aviso cuando falla una acción del servidor: lo que ella explicó o, si no se entiende, `fallback`. */
export function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message && !TECHNICAL.test(err.message) ? err.message : fallback
}
