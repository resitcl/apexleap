import { awaitsValidation } from '@/lib/payment-status'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

/**
 * Quiénes tienen algo vencido que no han avisado que transfirieron. Es la misma regla con que se bloquea el portal:
 * el profesor y las citaciones no pueden decir que alguien no entrena por una deuda que el club está revisando.
 */
export async function getDebtorIds(clubId: string): Promise<Set<string>> {
  const supabase = createAdminClient()
  const overdue = await fetchAllRows((from, to) =>
    supabase
      .from('payments')
      .select('athlete_id, status, payment_method, notes', { count: 'exact' })
      .eq('club_id', clubId)
      .eq('status', 'overdue')
      .order('id')
      .range(from, to),
  )
  return new Set(overdue.filter((p) => !awaitsValidation(p)).map((p) => p.athlete_id as string))
}
