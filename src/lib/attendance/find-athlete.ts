import { normalizeDocument } from '@/lib/payment-import-format'
import type { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

/**
 * La persona del club que tiene ese RUT o documento. La ficha lo guarda como cada uno lo escribió
 * («12.345.678-9», «12345678-9»), así que los dos se comparan completos y sin puntos ni guion.
 * Si dos personas activas comparten el documento no se sabe cuál llegó, y no se devuelve ninguna.
 */
export async function findAthleteByDocument(
  supabase: ReturnType<typeof createAdminClient>,
  clubId: string,
  documentNumber: string,
) {
  const wanted = normalizeDocument(documentNumber)
  if (!wanted) return null

  const athletes = await fetchAllRows((from, to) =>
    supabase
      .from('athletes')
      .select('id, name, status, health_status, document_number', { count: 'exact' })
      .eq('club_id', clubId)
      .is('archived_at', null)
      .not('document_number', 'is', null)
      .order('id')
      .range(from, to),
  )
  const same = athletes.filter((a) => normalizeDocument(a.document_number) === wanted)
  const active = same.filter((a) => a.status === 'active')
  if (active.length > 1) return null
  return active[0] ?? same[0] ?? null
}
