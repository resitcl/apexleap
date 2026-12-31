'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'
import { getClubId, assertClubCapability, assertClubStaff } from '@/lib/actions/club-context'
import { pickSchemaFields } from '@/lib/safe-update'
import { DEFAULT_GRACE_DAYS } from '@/lib/athlete-enrollment-shared'

const optionalPositiveInt = z.preprocess(
  (value) => value === '' || value == null ? null : value,
  z.coerce.number().int().positive().nullable()
)

// Vacío no es 0: con 0 el portal se limita al primer día de atraso.
const graceDays = z.preprocess(
  (value) => value === '' || value == null ? DEFAULT_GRACE_DAYS : value,
  z.coerce.number().int().min(0)
)

const planSchema = z.object({
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  description: z.string().optional(),
  price: z.coerce.number().min(0, 'El precio no puede ser negativo'),
  enrollment_fee: z.coerce.number().min(0).default(0),
  billing_cycle: z.enum(['monthly', 'quarterly', 'semiannual', 'annual', 'single']).default('monthly'),
  session_limit: optionalPositiveInt,
  multi_sede: z.boolean().default(false),
  content_level: z.string().optional().nullable(),
  grace_period_days: graceDays,
  is_visible: z.boolean().default(true),
  is_active: z.boolean().default(true),
})

export type PlanInput = z.infer<typeof planSchema>


export async function getPlans() {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('plans')
    .select('*, subscriptions(id, status, athletes(id, name))')
    .eq('club_id', clubId)
    .order('price', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getPlanById(id: string) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('plans')
    .select('*, subscriptions(id, status, athlete_id, start_date, end_date, athletes(id, name))')
    .eq('id', id)
    .eq('club_id', clubId)
    .single()

  if (error) throw new Error(error.message)
  return data
}

export async function createPlan(input: PlanInput) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const parsed = planSchema.parse(input)
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('plans')
    .insert({ ...parsed, club_id: clubId })
    .select()
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/plans')
  return data
}

export async function updatePlan(id: string, input: Partial<PlanInput>) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const safeUpdate = pickSchemaFields(planSchema, input)
  const { data, error } = await supabase
    .from('plans')
    .update(safeUpdate)
    .eq('id', id)
    .eq('club_id', clubId)
    .select()
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/plans')
  revalidatePath(`/dashboard/plans/${id}`)
  return data
}

export async function deletePlan(id: string) {
  await assertClubCapability('finances')
  const clubId = await getClubId()
  const supabase = createAdminClient()

  const { error } = await supabase
    .from('plans')
    .delete()
    .eq('id', id)
    .eq('club_id', clubId)

  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/plans')
}
