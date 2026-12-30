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
  rankStamp,
  readBeltProgression,
  readGraduations,
  readRank,
  undoGraduation,
  unregisteredClasses,
  type BeltProgression,
  type Rank,
} from '@/lib/belt-progression'
import { changeAthleteMeta } from '@/lib/athlete-meta'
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
type Student = { id: string; technical_meta: Meta }

const CHANGED = 'Su cinturón cambió mientras esta ventana estaba abierta. Revisa cómo quedó antes de seguir.'
const isAsSeen = (meta: Meta, seen: string) => rankStamp(readRank(meta), readGraduations(meta)) === seen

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
  const { settings } = await getClubProgression()

  const failed: string[] = []
  await Promise.all(steps.map(async ({ id, belt, stripes }) => {
    let name = 'alguien de la lista'
    const { error } = await changeAthleteMeta(id, async (student) => {
      name = student.name
      return graduate(student.technical_meta, { belt, stripes }, date, await classesUntil(student, date, settings, timeZone))
    })
    if (error) failed.push(`${name}: ${error.replace(/\.$/, '')}`)
  }))
  refresh()
  return failed.length > 0 ? { error: `No se pudo graduar a ${failed.join('; ')}.` } : {}
}

/**
 * Corrige el cinturón, los grados o desde cuándo se cuentan sus clases. No suma una graduación.
 * `seen` es el `rankStamp` de lo que mostraba la pantalla.
 */
export async function correctAthleteRank(id: string, seen: string, rank: Rank, date: string | null, extra: number): Promise<Result> {
  await assertClubStaff()
  if (!isRank(rank)) return { error: 'Elige el cinturón y los grados.' }
  if (date !== null && (!isYmd(date) || date > todayYmd(await getClubTimeZone()))) return { error: 'La fecha de la última graduación no puede ser futura.' }
  if (!Number.isInteger(extra) || extra < 0 || extra > 9999) return { error: 'Revisa las clases sin registrar.' }
  const result = await changeAthleteMeta(id, ({ technical_meta: meta }) =>
    isAsSeen(meta, seen) ? { meta: correctRank(meta, rank, date, extra) } : { error: CHANGED })
  refresh()
  return result
}

/**
 * Vuelve al cinturón y los grados que tenía antes de la última graduación. Con `seen` no deshace otra: si se
 * repite porque no llegó la respuesta, la primera ya quedó deshecha.
 */
export async function undoLastGraduation(id: string, seen: string): Promise<Result> {
  await assertClubStaff()
  const result = await changeAthleteMeta(id, ({ technical_meta }) => {
    if (!isAsSeen(technical_meta, seen)) return { error: CHANGED }
    const meta = undoGraduation(technical_meta)
    return meta ? { meta } : { error: 'No hay una graduación que deshacer.' }
  })
  refresh()
  return result
}
