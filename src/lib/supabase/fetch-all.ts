/**
 * Lee TODAS las filas de una consulta, paginando.
 *
 * PostgREST (Supabase) corta cada respuesta en `max-rows` (1.000 por defecto) sin avisar. Las
 * consultas que suman o cuentan "todo" (KPIs, exportaciones) quedaban truncadas en silencio
 * cuando el club pasaba de 1.000 cuotas o suscripciones, y como no llevaban orden, sobre una
 * parte arbitraria del historial.
 *
 * La consulta debe pedir `{ count: 'exact' }` y un orden ESTABLE (p. ej. `.order('id')`); sin
 * orden estable dos páginas pueden repetir u omitir filas.
 *
 *   const rows = await fetchAllRows((from, to) =>
 *     supabase
 *       .from('payments')
 *       .select('status, amount', { count: 'exact' })
 *       .eq('club_id', clubId)
 *       .order('id')
 *       .range(from, to),
 *   )
 *
 * Es una corrección de exactitud, no de rendimiento: para clubes grandes lo correcto es mover
 * estos agregados a SQL (vista o RPC con `sum`/`count`).
 */

type PageResult<T> = {
  data: T[] | null
  error: { message: string } | null
  count?: number | null
}

const PAGE_SIZE = 1000
/** Tope de seguridad contra un bucle sin fin (200 páginas = 200.000 filas). */
const MAX_PAGES = 200
/** Cuántas páginas se piden a la vez, como mucho. */
const AT_ONCE = 10

export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = []

  for (let i = 0; i < MAX_PAGES; i++) {
    // Se avanza por filas realmente recibidas: si el servidor recorta la página por debajo de
    // PAGE_SIZE, la siguiente petición continúa donde quedó en vez de saltarse filas.
    const from = rows.length
    const { data, error, count } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)

    const batch = data ?? []
    rows.push(...batch)

    if (batch.length === 0) break
    // La primera vino completa y ya se sabe cuántas son: las que siguen se piden a la vez. Si alguna llega corta,
    // se deja ahí y el ciclo sigue desde esa fila.
    if (i === 0 && batch.length === PAGE_SIZE && typeof count === 'number' && count > PAGE_SIZE) {
      const starts = Array.from({ length: Math.min(Math.ceil(count / PAGE_SIZE) - 1, AT_ONCE) }, (_, k) => (k + 1) * PAGE_SIZE)
      for (const next of await Promise.all(starts.map((start) => page(start, start + PAGE_SIZE - 1)))) {
        if (next.error) throw new Error(next.error.message)
        rows.push(...(next.data ?? []))
        if (rows.length % PAGE_SIZE !== 0) break
      }
    }
    if (typeof count === 'number') {
      if (rows.length >= count) break
    } else if (batch.length < PAGE_SIZE) {
      break
    }
  }

  return rows
}
