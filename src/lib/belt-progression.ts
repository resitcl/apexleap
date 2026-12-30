import { addDaysYmd, startOfDayInTimeZone } from '@/lib/billing-utils'
import { sportName } from '@/lib/sport-vocab'

/**
 * Progresión del jiu-jitsu: cuánto le falta a cada alumno para su próximo grado y su próximo cinturón.
 *
 * El profesor define cuántas clases pide cada uno (`clubs.settings.belt_progression`) y la app cuenta las
 * asistencias válidas desde la última graduación (`athletes.technical_meta.graduations`). Cumplirlas
 * habilita: gradúa siempre el profesor. Son cálculos puros, sirven en el servidor y en el navegador.
 */

export const isBjj = (sport: string | null | undefined) => !!sport && sportName(sport) === 'Jiu-Jitsu'

type Meta = Record<string, unknown> | null | undefined

// ─── Cinturones ──────────────────────────────────────────────────────────────

export const MAX_STRIPES = 4

/** Las edades cuentan por año de nacimiento, como en la IBJJF. Desde esta se usan los de adulto. */
const ADULT_AGE = 16

type Belt = { value: string; label: string; group?: string; minAge: number }

const WHITE: Belt = { value: 'white', label: 'Blanco', minAge: 0 }

const KIDS_BELTS: Belt[] = [
  { value: 'gray', label: 'Gris', minAge: 4 },
  { value: 'yellow', label: 'Amarillo', minAge: 7 },
  { value: 'orange', label: 'Naranja', minAge: 10 },
  { value: 'green', label: 'Verde', minAge: 13 },
].flatMap(({ value, label, minAge }) => [
  { value: `${value}_white`, label: `${label} y blanco`, group: 'Infantiles', minAge },
  { value, label, group: 'Infantiles', minAge },
  { value: `${value}_black`, label: `${label} y negro`, group: 'Infantiles', minAge },
])

const ADULT_BELTS: Belt[] = [
  { value: 'blue', label: 'Azul', group: 'Adultos', minAge: ADULT_AGE },
  { value: 'purple', label: 'Morado', group: 'Adultos', minAge: ADULT_AGE },
  { value: 'brown', label: 'Café', group: 'Adultos', minAge: 18 },
  { value: 'black', label: 'Negro', group: 'Adultos', minAge: 19 },
]

/** Todos los cinturones, de menor a mayor. */
export const BJJ_BELTS = [WHITE, ...KIDS_BELTS, ...ADULT_BELTS]

const ORDER = new Map(BJJ_BELTS.map((belt, i) => [belt.value, i]))
const beltOf = (value: string) => BJJ_BELTS[ORDER.get(value) ?? -1] as Belt | undefined
const isKidsBelt = (value: string) => beltOf(value)?.group === 'Infantiles'
/** De un solo color, sin franja. */
const isSolid = (value: string) => !value.includes('_')

/** Lo que tiene puesto alguien: su cinturón y sus grados. */
export type Rank = { belt: string; stripes: number }

const position = ({ belt, stripes }: Rank) => (ORDER.get(belt) ?? 0) * (MAX_STRIPES + 1) + stripes
export const isHigher = (rank: Rank, than: Rank) => position(rank) > position(than)

const ORDINALS = ['', 'primer', 'segundo', 'tercer', 'cuarto']

/** «cinturón azul». */
export const beltName = (belt: string) => `cinturón ${(beltOf(belt)?.label ?? belt).toLowerCase()}`
/** Lo que se recibe al llegar ahí: «tercer grado» o, sin grados, «cinturón morado». */
export const stepName = ({ belt, stripes }: Rank) => (stripes > 0 ? `${ORDINALS[stripes]} grado` : beltName(belt))
/** «Azul, 2 grados». */
export function rankName({ belt, stripes }: Rank): string {
  const label = beltOf(belt)?.label ?? belt
  return stripes > 0 ? `${label}, ${stripes} ${stripes === 1 ? 'grado' : 'grados'}` : label
}

export const yearAge = (birthDate: string | null | undefined, today: string) =>
  birthDate ? Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) : null

/** ¿Va por los cinturones infantiles? Los deja el año en que cumple 16. Sin fecha de nacimiento manda el que usa. */
const isOnKidsPath = (belt: string, age: number | null) =>
  isKidsBelt(belt) ? age === null || age < ADULT_AGE : belt === WHITE.value && age !== null && age < ADULT_AGE

/** El cinturón que viene, o `null` si ya no hay otro. */
function beltAfter(belt: string, age: number | null, solidKidsBelts: boolean): string | null {
  const after = (belts: Belt[]) => belts.slice(belts.findIndex((b) => b.value === belt) + 1)
  if (!isOnKidsPath(belt, age)) return after(ADULT_BELTS)[0]?.value ?? null
  return after(KIDS_BELTS).find((b) => !solidKidsBelts || isSolid(b.value))?.value ?? ADULT_BELTS[0].value
}

// ─── Clases que pide cada paso ───────────────────────────────────────────────

export const PROGRESSION_GROUPS = [
  { key: 'kids', label: 'Infantiles', detail: 'Hasta el año en que cumplen 15' },
  { key: 'white', label: 'Blanco' },
  { key: 'blue', label: 'Azul' },
  { key: 'purple', label: 'Morado' },
  { key: 'brown', label: 'Café' },
] as const

type GroupKey = (typeof PROGRESSION_GROUPS)[number]['key']

/** `stripe`: clases por cada grado. `belt`: las que van del cuarto grado al cinturón siguiente. */
export type StepClasses = { stripe: number; belt: number }

export type BeltProgression = Record<GroupKey, StepClasses> & {
  /** Los niños usan solo los colores enteros, sin los cinturones con franja blanca o negra. */
  solidKidsBelts: boolean
  /** Para quien no tiene fecha de su última graduación: sus clases se cuentan desde este día. Sin él, todas. */
  countFrom: string | null
}

export const MAX_STEP_CLASSES = 500

/**
 * Punto de partida, para que el profesor lo ajuste. Con tres clases por semana se acerca a los mínimos de
 * la IBJJF: dos años de azul, un año y medio de morado y uno de café.
 */
const DEFAULT_PROGRESSION: BeltProgression = {
  kids: { stripe: 20, belt: 20 },
  white: { stripe: 30, belt: 30 },
  blue: { stripe: 65, belt: 65 },
  purple: { stripe: 50, belt: 50 },
  brown: { stripe: 40, belt: 40 },
  solidKidsBelts: false,
  countFrom: null,
}

const YMD = /^\d{4}-\d{2}-\d{2}$/
/** Una fecha del calendario, AAAA-MM-DD. El 31 de febrero no lo es. */
export function isYmd(value: unknown): value is string {
  if (typeof value !== 'string' || !YMD.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export const isStepClasses = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_STEP_CLASSES

/** Lo guardado en el club; lo que falte o no sirva toma el valor inicial. */
export function readBeltProgression(saved: unknown): BeltProgression {
  const raw = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<string, unknown>>
  const step = (key: GroupKey): StepClasses => {
    const { stripe, belt } = (raw[key] ?? {}) as Partial<StepClasses>
    const initial = DEFAULT_PROGRESSION[key]
    return { stripe: isStepClasses(stripe) ? stripe : initial.stripe, belt: isStepClasses(belt) ? belt : initial.belt }
  }
  return {
    kids: step('kids'), white: step('white'), blue: step('blue'), purple: step('purple'), brown: step('brown'),
    solidKidsBelts: raw.solidKidsBelts === true,
    countFrom: isYmd(raw.countFrom) ? raw.countFrom : null,
  }
}

export const classesPerBelt = ({ stripe, belt }: StepClasses) => stripe * MAX_STRIPES + belt

/** Cuántas asistencias de cada alumno bastan para saber si ya cumplió su próximo paso. */
export const mostClassesInAStep = (settings: BeltProgression) =>
  Math.max(...PROGRESSION_GROUPS.flatMap(({ key }) => [settings[key].stripe, settings[key].belt]))

// ─── Graduaciones ────────────────────────────────────────────────────────────

export type Graduation = Rank & {
  /** Día en que la recibió, AAAA-MM-DD. */
  date: string | null
  /** Las clases que llevaba al recibirla. */
  classes?: number
  /** Clases posteriores que la app no tiene registradas y también cuentan. */
  extra?: number
  /** Lo que tenía antes. Solo en las que se hicieron en la app: esas se pueden deshacer. */
  from?: Rank
}

const toStripes = (value: unknown) => Math.min(Math.max(Math.trunc(Number(value)) || 0, 0), MAX_STRIPES)

function toRank(value: unknown): Rank | null {
  const { belt, stripes } = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return typeof belt === 'string' && ORDER.has(belt) ? { belt, stripes: toStripes(stripes) } : null
}

/** Lo que alguien escribió en una planilla: «Azul» y 2, «gris y blanco» y nada. `null` si ese cinturón no existe. */
export function rankFromText(belt: string, stripes: unknown): Rank | null {
  const found = BJJ_BELTS.find((b) => b.label.localeCompare(belt.trim(), 'es', { sensitivity: 'base' }) === 0)
  return found ? { belt: found.value, stripes: toStripes(stripes) } : null
}

/** Los campos de la ficha que se manejan graduando o corrigiendo, no desde un formulario. */
export const isRankField = ({ key }: { key: string }) => key === 'belt' || key === 'stripes'

/** El cinturón y los grados de la ficha, o `null` si nadie los ha registrado. */
export const readRank = (meta: Meta): Rank | null => toRank(meta)

/** De la más antigua a la más nueva. */
export function readGraduations(meta: Meta): Graduation[] {
  const saved = Array.isArray(meta?.graduations) ? (meta.graduations as Record<string, unknown>[]) : []
  return saved.flatMap((item) => {
    const rank = toRank(item)
    if (!rank) return []
    const count = (key: string) => (typeof item[key] === 'number' && item[key] >= 0 ? { [key]: item[key] } : {})
    const from = toRank(item.from)
    return [{ ...rank, date: isYmd(item.date) ? item.date : null, ...count('classes'), ...count('extra'), ...(from && { from }) }]
  })
}

/**
 * Desde qué día cuentan las clases para el próximo paso: el siguiente a la última graduación o, si no tiene
 * fecha, el que definió el club. `null` es desde la primera.
 */
export function countingFrom(meta: Meta, settings: BeltProgression): string | null {
  const date = readGraduations(meta).at(-1)?.date
  return date ? addDaysYmd(date, 1) : settings.countFrom
}

/** Clases que hizo desde entonces y que la app no tiene registradas. */
export const unregisteredClasses = (meta: Meta) => readGraduations(meta).at(-1)?.extra ?? 0

/** Las clases que cuentan para el próximo paso. `visits`: el momento de cada asistencia válida. */
export function countClasses(meta: Meta, visits: string[], settings: BeltProgression, timeZone: string): number {
  const from = countingFrom(meta, settings)
  const start = from ? startOfDayInTimeZone(from, timeZone).getTime() : 0
  return unregisteredClasses(meta) + visits.filter((at) => Date.parse(at) >= start).length
}

const withRank = (meta: Meta, { belt, stripes }: Rank, graduations: Graduation[]) =>
  ({ ...meta, belt, stripes: String(stripes), graduations })

/** La ficha después de graduar a alguien, o por qué no se puede. */
export function graduate(meta: Meta, rank: Rank, date: string, classes: number): { meta: Record<string, unknown> } | { error: string } {
  const current = readRank(meta)
  const history = readGraduations(meta)
  const last = history.at(-1)
  if (!current) return { error: 'primero registra el cinturón que tiene hoy' }
  if (!isHigher(rank, current)) return { error: `ya tiene ${rankName(current).toLowerCase()}` }
  if (last?.date && date < last.date) return { error: 'la fecha es anterior a su última graduación' }
  return { meta: withRank(meta, rank, [...history, { ...rank, date, classes, from: current }]) }
}

/** Corrige lo que tiene hoy y desde cuándo se cuentan sus clases, sin sumar una graduación. */
export function correctRank(meta: Meta, rank: Rank, date: string | null, extra: number): Record<string, unknown> {
  const history = readGraduations(meta)
  const last = history.at(-1)
  const from = last?.from && isHigher(rank, last.from) ? last.from : undefined
  const start: Graduation = {
    ...rank, date,
    ...(last?.classes !== undefined && { classes: last.classes }),
    ...(extra > 0 && { extra }),
    ...(from && { from }),
  }
  const before = history.slice(0, -1)
  // Sin fecha ni clases que sumar no hay nada que recordar: basta el cinturón de la ficha.
  return withRank(meta, rank, date || extra > 0 || from ? [...before, start] : before)
}

/**
 * Su cinturón y sus graduaciones en un texto. La pantalla lo manda con cada cambio: si ya no es el de la ficha,
 * alguien la cambió después de abrirla.
 */
export const rankStamp = (rank: Rank | null, graduations: Graduation[]) => JSON.stringify([rank, graduations])

/** La ficha como estaba antes de la última graduación, o `null` si no hay ninguna que deshacer. */
export function undoGraduation(meta: Meta): Record<string, unknown> | null {
  const history = readGraduations(meta)
  const from = history.at(-1)?.from
  return from ? withRank(meta, from, history.slice(0, -1)) : null
}

/**
 * Lo que llega de un formulario de la ficha, con el cinturón y las graduaciones que ya tenía: esos cambian solo
 * al graduar o corregir. Mientras no tenga cinturón registrado, vale el que diga el formulario.
 */
export function keepRank(saved: Meta, incoming: Record<string, unknown>): Record<string, unknown> {
  const next = { ...incoming }
  delete next.graduations
  if (!readRank(saved)) return next
  const { belt, stripes, graduations } = saved as Record<string, unknown>
  return { ...next, belt, stripes, ...(graduations !== undefined && { graduations }) }
}

// ─── Avance ──────────────────────────────────────────────────────────────────

/** Un paso con sus clases: las que lleva, las que pide y las que faltan. */
export type Goal = Rank & { done: number; total: number; left: number }

export type BeltProgress = {
  /** Lo próximo que recibe: otro grado o, con cuatro, el cinturón siguiente. */
  next: Goal
  /** El cinturón siguiente, contando los grados que faltan. */
  belt: Goal
  /** Clases que pide cada paso de este cinturón. */
  steps: StepClasses
  /** Ya cumplió las clases de lo próximo. */
  ready: boolean
  /** Le faltan pocas y ya tiene la edad: sirve para avisar con tiempo. */
  isNear: boolean
  /** Cumple las clases, pero ese cinturón se entrega desde esta edad. */
  waitsForAge: number | null
}

const NEAR_CLASSES = 5

const goal = (rank: Rank, done: number, total: number): Goal => ({ ...rank, done, total, left: total - done })

/** `null` en el cinturón negro: sus grados se dan por años, no por clases. */
export function beltProgress(rank: Rank, classes: number, settings: BeltProgression, age: number | null): BeltProgress | null {
  const { belt, stripes } = rank
  const following = beltAfter(belt, age, settings.solidKidsBelts)
  if (!following) return null

  const steps = settings[isKidsBelt(belt) || isOnKidsPath(belt, age) ? 'kids' : (belt as GroupKey)]
  const toBelt = stripes >= MAX_STRIPES
  const needed = toBelt ? steps.belt : steps.stripe
  // Lo que pase de la meta no se guarda para el paso siguiente: así el avance nunca retrocede al graduar.
  const done = Math.min(classes, needed)
  const nextRank = toBelt ? { belt: following, stripes: 0 } : { belt, stripes: stripes + 1 }
  const minAge = beltOf(following)?.minAge ?? 0
  const tooYoung = toBelt && age !== null && age < minAge

  return {
    next: goal(nextRank, done, needed),
    belt: goal({ belt: following, stripes: 0 }, stripes * steps.stripe + done, classesPerBelt(steps)),
    steps,
    ready: done >= needed && !tooYoung,
    isNear: done < needed && needed - done <= NEAR_CLASSES && !tooYoung,
    waitsForAge: done >= needed && tooYoung ? minAge : null,
  }
}

/** Cómo va, dicho a la persona: «Te faltan 27 clases para tu tercer grado». */
export function progressHeadline({ next }: BeltProgress): string {
  const goalName = `tu ${stepName(next)}`
  if (next.left === 0) return `Ya tienes las clases para ${goalName}`
  return `${next.left === 1 ? 'Te falta 1 clase' : `Te faltan ${next.left} clases`} para ${goalName}`
}

/** «unas 9 semanas», «unos 5 meses»: lo que toman esas clases viniendo `perWeek` veces por semana. */
export function timeFor(classes: number, perWeek: number): string | null {
  if (classes <= 0 || perWeek <= 0) return null
  const weeks = Math.ceil(classes / perWeek)
  if (weeks === 1) return 'una semana'
  if (weeks < 9) return `unas ${weeks} semanas`
  const months = Math.round(weeks / 4.345)
  return months < 30 ? `unos ${months} meses` : `unos ${Math.round(months / 12)} años`
}
