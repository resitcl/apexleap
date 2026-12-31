'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'
import { getClubId, assertClubStaff } from '@/lib/actions/club-context'
import { pickSchemaFields } from '@/lib/safe-update'
import { one } from '@/lib/supabase/one'

const scheduleSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  day_of_week: z.array(z.number().int().min(0).max(6)).min(1, 'Selecciona al menos un día'),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  start_date: z.string().min(1),
  end_date: z.string().optional().nullable(),
  capacity: z.coerce.number().int().positive().optional().nullable(),
  venue_id: z.string().uuid().optional().nullable(),
  access_rule: z.enum(['open', 'subscription', 'profile']).default('subscription'),
  is_active: z.boolean().default(true),
})

export type ScheduleInput = z.infer<typeof scheduleSchema>


export async function getSchedules(filters?: { venueId?: string }) {
  const clubId = await getClubId()
  const supabase = createAdminClient()

  let q = supabase
    .from('schedules')
    .select('*, venues(id, name), attendance(id, checked_in_at, athletes(id, name))')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .order('start_time', { ascending: true })

  if (filters?.venueId) q = q.eq('venue_id', filters.venueId)

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Las clases activas, sin su asistencia: lo justo para elegir una. */
export async function getActiveClasses() {
  await assertClubStaff()
  const clubId = await getClubId()
  const { data, error } = await createAdminClient()
    .from('schedules')
    .select('id, name, start_time, end_time, day_of_week')
    .eq('club_id', clubId)
    .eq('is_active', true)
    .order('start_time')
  if (error) throw new Error(error.message)
  return (data ?? []) as { id: string; name: string; start_time: string; end_time: string; day_of_week: number[] }[]
}

/** Las clases desactivadas. No salen en ninguna otra parte: el calendario las muestra aparte para poder reactivarlas. */
export async function getInactiveSchedules(filters?: { venueId?: string }) {
  await assertClubStaff()
  let q = createAdminClient()
    .from('schedules')
    .select('id, name, start_time, end_time, day_of_week, venues(name)')
    .eq('club_id', await getClubId())
    .eq('is_active', false)
    .order('name')
  if (filters?.venueId) q = q.eq('venue_id', filters.venueId)

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []).map((s) => ({
    id: s.id as string,
    name: s.name as string,
    start_time: s.start_time as string,
    end_time: s.end_time as string,
    day_of_week: s.day_of_week as number[],
    venue: one<{ name: string }>(s.venues)?.name ?? null,
  }))
}

export async function createSchedule(input: Omit<ScheduleInput, 'is_active'>) {
  await assertClubStaff()
  const clubId = await getClubId()
  const parsed = scheduleSchema.parse(input)
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('schedules')
    .insert({
      ...parsed,
      club_id: clubId,
      end_date: parsed.end_date || null,
      capacity: parsed.capacity || null,
      venue_id: parsed.venue_id || null,
    })
    .select()
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/calendar')
  return data
}

export async function updateSchedule(id: string, input: Partial<ScheduleInput>) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const safeUpdate = pickSchemaFields(scheduleSchema, input)
  const { data, error } = await supabase
    .from('schedules')
    .update(safeUpdate)
    .eq('id', id)
    .eq('club_id', clubId)
    .select()
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/calendar')
  return data
}
