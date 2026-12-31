import type { ClubDocument } from '@/components/documents/documents'
import type { getAthleteById } from '@/lib/actions/athletes'
import type { PaymentRow } from '@/lib/actions/payments'
import { shownStatus } from '@/lib/athlete-rules'
import { calendarDateInTimeZone } from '@/lib/attendance/clubCheckIn'
import { paidDay } from '@/lib/billing-utils'
import { one } from '@/lib/supabase/one'

export type ProfilePlan = { id: string; name: string; price: number; billing_cycle: string }

export type ProfileSubscription = {
  id: string
  status: string
  created_at: string
  start_date: string
  end_date: string | null
  next_billing_date: string | null
  billing_anchor_day: number | null
  plan: ProfilePlan | null
}

export type ProfileInjury = {
  id: string
  diagnosis: string
  severity: string | null
  /** Ninguna migración crea esta columna: puede faltar. */
  body_part?: string | null
  start_date: string
  estimated_recovery: string | null
  actual_recovery: string | null
  notes: string | null
}

/** Una asistencia, con el día del calendario del club en que ocurrió. */
export type ProfileVisit = { id: string; at: string; day: string; valid: boolean; className: string | null }

export type AthleteProfile = ReturnType<typeof readProfile>

/** Las relaciones tal como llegan de la base de datos. */
type Related = {
  subscriptions: (Omit<ProfileSubscription, 'plan'> & { plans: unknown })[] | null
  payments: (Omit<PaymentRow, 'athletes' | 'plans'> & { plans: unknown })[] | null
  attendance: { id: string; checked_in_at: string; is_valid: boolean; schedules: unknown }[] | null
  injuries: ProfileInjury[] | null
  documents: Omit<ClubDocument, 'athletes'>[] | null
}

/** Lo que entrega `getAthleteById`, con sus relaciones listas para mostrar. Todo va de lo más nuevo a lo más viejo. */
export function readProfile(raw: Awaited<ReturnType<typeof getAthleteById>>, timeZone: string) {
  const { subscriptions, payments, attendance, injuries, documents } = raw as unknown as Related
  const person = { id: raw.id as string, name: raw.name as string, email: (raw.email?.trim() || null) as string | null }

  return {
    ...person,
    phone: raw.phone as string | null,
    document: raw.document_number as string | null,
    birthDate: raw.birth_date as string | null,
    photoUrl: raw.photo_url as string | null,
    status: shownStatus(raw),
    health: raw.health_status as string,
    notes: (raw.notes ?? '') as string,
    emergencyContact: raw.emergency_contact as string | null,
    emergencyPhone: raw.emergency_phone as string | null,
    technicalMeta: (raw.technical_meta ?? {}) as Record<string, unknown>,
    jerseyNumber: (raw.jersey_number ?? null) as number | null,
    categoryId: (raw.category_id ?? null) as string | null,
    createdAt: raw.created_at as string,
    archivedAt: (raw.archived_at ?? null) as string | null,
    /** Ya entró alguna vez a su portal. */
    hasAccount: !!raw.user_id,
    clubRole: raw.clubRole,
    subscriptions: (subscriptions ?? []).map((s): ProfileSubscription => ({ ...s, plan: one<ProfilePlan>(s.plans) })),
    payments: (payments ?? []).map((p): PaymentRow => ({
      ...p, paid_at: p.paid_at && paidDay(p.paid_at, timeZone), athletes: person, plans: one<NonNullable<PaymentRow['plans']>>(p.plans),
    })),
    visits: (attendance ?? []).map((a): ProfileVisit => ({
      id: a.id,
      at: a.checked_in_at,
      day: calendarDateInTimeZone(new Date(a.checked_in_at), timeZone),
      valid: a.is_valid,
      className: one<{ name: string }>(a.schedules)?.name ?? null,
    })),
    injuries: injuries ?? [],
    documents: (documents ?? []).map((d) => ({ ...d, athletes: person }) as ClubDocument),
  }
}
