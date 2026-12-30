'use server'

import { revalidatePath } from 'next/cache'
import { assertClubStaff, getClubId } from '@/lib/actions/club-context'
import {
  BJJ_BELTS,
  MAX_STEP_CLASSES,
  MAX_STRIPES,
  PROGRESSION_GROUPS,
  correctRank,
  countingFrom,
  graduate,
  isStepClasses,
  isYmd,
  readBeltProgression,
  undoGraduation,
  unregisteredClasses,
  type BeltProgression,
  type Rank,
} from '@/lib/belt-progression'
import { addDaysYmd, startOfDayInTimeZone, todayYmd } from '@/lib/billing-utils'
import { getClubTimeZone } from '@/lib/club-timezone'
import { getClubProgression } from '@/lib/graduations'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Graduaciones del jiu-jitsu. Las hace cualquiera del equipo: profesor o administrador. Lo que no se puede
 * guardar vuelve en `error`, porque el mensaje de un error lanzado no llega a la pantalla en producción.
 */
type Result = { error?: string }

type Meta = Record<string, unknown> | null
type Student = { id: string; name: string; technical_meta: Meta }

async function getStudents(ids: string[]): Promise<Student[]> {
  const { data, error } = await createAdminClient()
    .from('athletes')
    .select('id, name, technical_meta')
    .eq('club_id', await getClubId())
    .is('archived_at', null)
    .in('id', ids)
  if (error) throw new Error(error.message)
  return data
}

async function saveMeta(id: string, technical_meta: Record<string, unknown>) {
  const { error } = await createAdminClient()
    .from('athletes').update({ technical_meta }).eq('id', id).eq('club_id', await getClubId())
  if (error) throw new Error(error.message)
}

const refresh = () => revalidatePath('/dashboard', 'layout')

const isRank = ({ belt, stripes }: Rank) =>
  BJJ_BELTS.some((b) => b.value === belt) && Number.isInteger(stripes) && stripes >= 0 && stripes <= MAX_STRIPES

/** Las clases que llevaba el día en que se gradúa, que también cuenta. */
async function classesUntil(student: Student, date: string, settings: BeltProgression, timeZone: string): Promise<number> {
  const from = countingFrom(student.technical_meta, settings)
  const query = createAdminClient()
    .from('attendance').select('id', { count: 'exact', head: true })
    .eq('club_id', await getClubId()).eq('athlete_id', student.id).eq('is_valid', true)
    .lt('checked_in_at', startOfDayInTimeZone(addDaysYmd(date, 1), timeZone).toISOString())
  const { count, error } = await (from ? query.gte('checked_in_at', startOfDayInTimeZone(from, timeZone).toISOString()) : query)
  if (error) throw new Error(error.message)
  return unregisteredClasses(student.technical_meta) + (count ?? 0)
}

/** Las clases que pide cada grado y cada cinturón. */
export async function saveBeltProgression(input: BeltProgression): Promise<Result> {
  await assertClubStaff()
  const wrong = PROGRESSION_GROUPS.find(({ key }) => !isStepClasses(input[key]?.stripe) || !isStepClasses(input[key]?.belt))
  if (wrong) return { error: `Revisa las clases de «${wrong.label}»: deben ser entre 1 y ${MAX_STEP_CLASSES}.` }
  if (input.countFrom && (!isYmd(input.countFrom) || input.countFrom > todayYmd(await getClubTimeZone()))) {
    return { error: 'La fecha desde la que se cuentan las asistencias no puede ser futura.' }
  }

  const clubId = await getClubId()
  const supabase = createAdminClient()
  const { data: club, error: readError } = await supabase.from('clubs').select('settings').eq('id', clubId).single()
  if (readError) throw new Error(readError.message)
  const { error } = await supabase
    .from('clubs')
    // `readBeltProgression` deja solo lo que se conoce de lo que llegó.
    .update({
      settings: { ...(club.settings as Record<string, unknown> | null), belt_progression: readBeltProgression(input) },
      updated_at: new Date().toISOString(),
    })
    .eq('id', clubId)
  if (error) throw new Error(error.message)
  refresh()
  return {}
}

/** Entrega a cada persona, el mismo día, el cinturón y los grados que decidió el profesor. */
export async function graduateAthletes(steps: ({ id: string } & Rank)[], date: string): Promise<Result> {
  await assertClubStaff()
  const timeZone = await getClubTimeZone()
  if (!steps.every(isRank)) return { error: 'Elige el cinturón y los grados.' }
  if (!isYmd(date) || date > todayYmd(timeZone)) return { error: 'La fecha de la graduación no puede ser futura.' }
  const [students, { settings }] = await Promise.all([getStudents(steps.map((s) => s.id)), getClubProgression()])

  const results = await Promise.all(steps.map(async ({ id, belt, stripes }) => {
    const student = students.find((s) => s.id === id)
    if (!student) return 'una ficha que ya no está en la lista'
    const result = graduate(student.technical_meta, { belt, stripes }, date, await classesUntil(student, date, settings, timeZone))
    if ('error' in result) return `${student.name}: ${result.error}`
    await saveMeta(id, result.meta)
    return null
  }))
  refresh()
  const failed = results.filter((r) => r !== null)
  return failed.length > 0 ? { error: `No se pudo graduar a ${failed.join('; ')}.` } : {}
}

/** Corrige el cinturón, los grados o desde cuándo se cuentan sus clases. No suma una graduación. */
export async function correctAthleteRank(id: string, rank: Rank, date: string | null, extra: number): Promise<Result> {
  await assertClubStaff()
  if (!isRank(rank)) return { error: 'Elige el cinturón y los grados.' }
  if (date !== null && (!isYmd(date) || date > todayYmd(await getClubTimeZone()))) return { error: 'La fecha de la última graduación no puede ser futura.' }
  if (!Number.isInteger(extra) || extra < 0 || extra > 9999) return { error: 'Revisa las clases sin registrar.' }
  const [student] = await getStudents([id])
  if (!student) return { error: 'No encontramos su ficha. Recarga la página.' }
  await saveMeta(id, correctRank(student.technical_meta, rank, date, extra))
  refresh()
  return {}
}

/** Vuelve al cinturón y los grados que tenía antes de la última graduación. */
export async function undoLastGraduation(id: string): Promise<Result> {
  await assertClubStaff()
  const [student] = await getStudents([id])
  const before = student && undoGraduation(student.technical_meta)
  if (!before) return { error: 'No hay una graduación que deshacer.' }
  await saveMeta(id, before)
  refresh()
  return {}
}
