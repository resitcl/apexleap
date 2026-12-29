'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'
import { getClubId, assertClubStaff } from '@/lib/actions/club-context'
import { todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'

const injurySchema = z.object({
  athlete_id: z.string().uuid(),
  diagnosis: z.string().min(2),
  severity: z.enum(['low', 'medium', 'high']).default('medium'),
  body_part: z.string().optional().nullable(),
  start_date: z.string(),
  estimated_recovery: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
})

export type InjuryInput = z.infer<typeof injurySchema>


export async function createInjury(input: InjuryInput) {
  await assertClubStaff()
  const clubId = await getClubId()
  const parsed = injurySchema.parse(input)
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('injuries')
    .insert({ ...parsed, club_id: clubId })
    .select()
    .single()

  if (error) throw new Error(error.message)

  // Update athlete health_status
  await supabase
    .from('athletes')
    .update({ health_status: 'injured' })
    .eq('id', parsed.athlete_id)
    .eq('club_id', clubId)

  revalidatePath(`/dashboard/athletes/${parsed.athlete_id}`)
  return data
}

export async function resolveInjury(injuryId: string, athleteId: string) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { error } = await supabase
    .from('injuries')
    .update({ actual_recovery: todayYmd(await getClubTimeZone()) })
    .eq('id', injuryId)
    .eq('club_id', clubId)

  if (error) throw new Error(error.message)

  // Check if there are still active injuries
  const { data: activeInjuries } = await supabase
    .from('injuries')
    .select('id')
    .eq('athlete_id', athleteId)
    .eq('club_id', clubId)
    .is('actual_recovery', null)

  if (!activeInjuries?.length) {
    await supabase
      .from('athletes')
      .update({ health_status: 'healthy' })
      .eq('id', athleteId)
      .eq('club_id', clubId)
  }

  revalidatePath(`/dashboard/athletes/${athleteId}`)
}
