'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'
import { getClubId, assertClubStaff } from '@/lib/actions/club-context'
import { pickSchemaFields } from '@/lib/safe-update'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

const itemSchema = z.object({
  name: z.string().min(2),
  category: z.enum(['equipment', 'uniform', 'infrastructure', 'other']),
  description: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(0).default(1),
  quantity_min: z.coerce.number().int().min(0).default(0),
  condition: z.enum(['good', 'fair', 'poor', 'broken']).default('good'),
  assigned_to: z.string().uuid().optional().nullable(),
  purchase_date: z.string().optional().nullable(),
  purchase_price: z.coerce.number().min(0).optional().nullable(),
  serial_number: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  is_active: z.boolean().default(true),
})

export type ItemInput = z.infer<typeof itemSchema>


/** Todo el inventario del club: la pantalla suma, filtra y pagina sobre la lista completa. */
export async function getInventoryItems() {
  await assertClubStaff()
  const clubId = await getClubId()
  return fetchAllRows((from, to) =>
    createAdminClient()
      .from('inventory_items')
      .select('*, athletes(id, name, status)', { count: 'exact' })
      .eq('club_id', clubId)
      .order('category').order('name').order('id')
      .range(from, to),
  )
}

export async function createInventoryItem(input: ItemInput) {
  await assertClubStaff()
  const clubId = await getClubId()
  const parsed = itemSchema.parse(input)
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('inventory_items').insert({ ...parsed, club_id: clubId }).select().single()
  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/inventory')
  return data
}

export async function updateInventoryItem(id: string, input: Partial<ItemInput>) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('inventory_items')
    .update(pickSchemaFields(itemSchema, input))
    .eq('id', id).eq('club_id', clubId).select().single()
  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/inventory')
  return data
}

export async function deleteInventoryItem(id: string) {
  await assertClubStaff()
  const clubId = await getClubId()
  const supabase = createAdminClient()
  const { error } = await supabase
    .from('inventory_items').delete().eq('id', id).eq('club_id', clubId)
  if (error) throw new Error(error.message)
  revalidatePath('/dashboard/inventory')
}
