/** Supabase tipa toda relación como arreglo, aunque traiga una sola fila. */
export const one = <T,>(related: unknown): T | null => ((Array.isArray(related) ? related[0] : related) ?? null) as T | null
