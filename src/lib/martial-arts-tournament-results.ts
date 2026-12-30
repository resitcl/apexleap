/**
 * Resultados estructurados por torneo (BJJ y otros AM).
 * Se guardan en technical_meta.tournament_history[].results
 */

import { BJJ_BELTS, isBjj, readRank, yearAge } from '@/lib/belt-progression'

export type MedalTier = 'gold' | 'silver' | 'bronze' | 'fourth' | 'participant'

export type BjjDivisionFormat = 'gi' | 'nogi' | 'absolute_gi' | 'absolute_nogi'

/** Una línea de resultado (ej. Oro · Kimono, medio pesado · Master 1 · Cinturón café) */
export type TournamentPlacing = {
  id: string
  variant: 'bjj' | 'generic'
  /** Vacía mientras se escribe: así nadie guarda un oro por no tocar el selector. */
  medal: MedalTier | ''
  /** BJJ */
  divisionFormat?: BjjDivisionFormat
  weightClass?: string
  ageDivision?: string
  belt?: string
  /** Otros AM: clave de preset (kumite, kata, etc.) */
  categoryKey?: string
}

const MEDAL_LABELS: Record<MedalTier, string> = {
  gold: 'Oro',
  silver: 'Plata',
  bronze: 'Bronce',
  fourth: 'Cuarto lugar',
  participant: 'Sin medalla',
}

export const MEDAL_OPTIONS = Object.entries(MEDAL_LABELS).map(([value, label]) => ({ value: value as MedalTier, label }))

export const BJJ_FORMAT_OPTIONS: { value: BjjDivisionFormat; label: string }[] = [
  { value: 'gi', label: 'Kimono, por peso' },
  { value: 'nogi', label: 'Sin kimono, por peso' },
  { value: 'absolute_gi', label: 'Kimono, absoluto' },
  { value: 'absolute_nogi', label: 'Sin kimono, absoluto' },
]

/** Mismas claves que categorías IBJJF en sport-fields (adulto) */
export const BJJ_RESULT_WEIGHT_OPTIONS: { value: string; label: string }[] = [
  { value: 'rooster', label: 'Gallo' },
  { value: 'light_feather', label: 'Pluma ligero' },
  { value: 'feather', label: 'Pluma' },
  { value: 'light', label: 'Leve' },
  { value: 'middle', label: 'Medio' },
  { value: 'medium_heavy', label: 'Medio pesado' },
  { value: 'heavy', label: 'Pesado' },
  { value: 'super_heavy', label: 'Superpesado' },
  { value: 'ultra_heavy', label: 'Ultrapesado' },
]

/** «Pluma». */
export const weightName = (weightClass: string | null | undefined) =>
  BJJ_RESULT_WEIGHT_OPTIONS.find((o) => o.value === weightClass)?.label

export const BJJ_AGE_DIVISION_OPTIONS: { value: string; label: string }[] = [
  { value: 'kids', label: 'Infantil' },
  { value: 'juvenile_1', label: 'Juvenil' },
  { value: 'adult', label: 'Adulto' },
  { value: 'master_1', label: 'Master\u00a01' },
  { value: 'master_2', label: 'Master\u00a02' },
  { value: 'master_3', label: 'Master\u00a03' },
  { value: 'master_4', label: 'Master\u00a04' },
  { value: 'master_5', label: 'Master\u00a05' },
  { value: 'master_6', label: 'Master\u00a06' },
  { value: 'master_7', label: 'Master\u00a07' },
]

/** Desde qué edad se compite en cada división, contada por año de nacimiento como en la IBJJF. */
const AGE_DIVISIONS: [number, string][] = [
  [61, 'master_7'], [56, 'master_6'], [51, 'master_5'], [46, 'master_4'], [41, 'master_3'], [36, 'master_2'], [30, 'master_1'],
  [18, 'adult'], [16, 'juvenile_1'], [0, 'kids'],
]

const divisionOfAge = (age: number) => AGE_DIVISIONS.find(([from]) => age >= from)?.[1]

export const BJJ_BELT_AT_EVENT_OPTIONS = BJJ_BELTS.map(({ value, label }) => ({ value, label: `Cinturón ${label.toLowerCase()}` }))

/** Presets genéricos cuando el deporte no es BJJ (selector simple) */
export const GENERIC_AM_CATEGORY_BY_SPORT: Record<string, { value: string; label: string }[]> = {
  Karate: [
    { value: 'kumite_team', label: 'Kumite — equipo' },
    { value: 'kata_ind', label: 'Kata individual' },
    { value: 'kumite_u60', label: 'Kumite -60 kg' },
    { value: 'kumite_u67', label: 'Kumite -67 kg' },
    { value: 'kumite_u75', label: 'Kumite -75 kg' },
    { value: 'kumite_u84', label: 'Kumite -84 kg' },
    { value: 'kumite_o84', label: 'Kumite +84 kg' },
  ],
  Judo: [
    { value: 'nage_waza', label: 'Nage-waza / combate' },
    { value: '60', label: 'Categoría -60 kg' },
    { value: '66', label: 'Categoría -66 kg' },
    { value: '73', label: 'Categoría -73 kg' },
    { value: '81', label: 'Categoría -81 kg' },
    { value: '90', label: 'Categoría -90 kg' },
    { value: '100', label: 'Categoría -100 kg' },
    { value: '100plus', label: 'Categoría +100 kg' },
  ],
  Taekwondo: [
    { value: 'kyorugi', label: 'Kyorugi (combate)' },
    { value: 'poomsae', label: 'Poomsae' },
    { value: '54', label: 'Categoría -54 kg' },
    { value: '58', label: 'Categoría -58 kg' },
    { value: '63', label: 'Categoría -63 kg' },
    { value: '68', label: 'Categoría -68 kg' },
    { value: '74', label: 'Categoría -74 kg' },
    { value: '80', label: 'Categoría -80 kg' },
    { value: '87', label: 'Categoría -87 kg' },
    { value: '87plus', label: 'Categoría +87 kg' },
  ],
  'Muay Thai': [
    { value: 'fight_amateur', label: 'Combate amateur' },
    { value: 'fight_pro', label: 'Combate profesional' },
    { value: 'interclub', label: 'Interclub' },
  ],
  MMA: [
    { value: 'pro_debut', label: 'Combate / debut' },
    { value: 'amateur', label: 'Amateur' },
  ],
  Kickboxing: [
    { value: 'k1', label: 'K-1 / reglamento' },
    { value: 'lowkick', label: 'Low kick' },
  ],
  Lucha: [
    { value: 'fs_57', label: 'Libre -57 kg' },
    { value: 'fs_65', label: 'Libre -65 kg' },
    { value: 'fs_74', label: 'Libre -74 kg' },
    { value: 'fs_86', label: 'Libre -86 kg' },
    { value: 'fs_97', label: 'Libre -97 kg' },
    { value: 'gr', label: 'Greco' },
  ],
}

export function getGenericCategoryOptions(sportType: string): { value: string; label: string }[] {
  return GENERIC_AM_CATEGORY_BY_SPORT[sportType] ?? [
    { value: 'open', label: 'Categoría general / open' },
    { value: 'regional', label: 'Torneo regional' },
    { value: 'national', label: 'Torneo nacional' },
  ]
}

function labelMap<T extends { value: string; label: string }>(opts: T[], value: string | undefined): string {
  if (!value) return ''
  return opts.find((o) => o.value === value)?.label ?? value
}

/** Construye la línea legible en español (principalmente BJJ). */
export function formatTournamentPlacingLine(sportType: string, p: TournamentPlacing): string {
  return [p.medal && MEDAL_LABELS[p.medal], placingCategory(sportType, p)].filter(Boolean).join(' · ')
}

/** En qué compitió, sin el resultado: «Kimono, pluma · Adulto · Cinturón azul». */
export function placingCategory(sportType: string, p: TournamentPlacing): string {
  if (p.variant === 'generic' || !isBjj(sportType)) {
    return labelMap(getGenericCategoryOptions(sportType), p.categoryKey)
  }

  const fmt = p.divisionFormat ?? 'gi'
  const weightLbl = labelMap(BJJ_RESULT_WEIGHT_OPTIONS, p.weightClass)
  const ageLbl = labelMap(BJJ_AGE_DIVISION_OPTIONS, p.ageDivision)
  const beltLbl = labelMap(BJJ_BELT_AT_EVENT_OPTIONS, p.belt)

  const division = fmt.startsWith('absolute') ? 'absoluto' : weightLbl.toLowerCase()
  const modality = [fmt.endsWith('nogi') ? 'Sin kimono' : 'Kimono', division].filter(Boolean).join(', ')

  return [modality, ageLbl, beltLbl].filter(Boolean).join(' · ')
}

export function newPlacingId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

/** Con qué compite alguien, para no volver a preguntarlo. */
export type CompetitorDefaults = Partial<Pick<TournamentPlacing, 'weightClass' | 'ageDivision' | 'belt'>>

/** Lo que dice su ficha hoy. En un campeonato antiguo pudo ser otro: por eso son solo el punto de partida. */
export function competitorDefaults(meta: Record<string, unknown> | null | undefined, birthDate: string | null | undefined, today: string): CompetitorDefaults {
  const age = yearAge(birthDate, today)
  return {
    belt: readRank(meta)?.belt,
    weightClass: typeof meta?.weight_class === 'string' ? meta.weight_class : undefined,
    ageDivision: age === null ? undefined : divisionOfAge(age),
  }
}

export function createEmptyPlacing(sportType: string, defaults: CompetitorDefaults = {}): TournamentPlacing {
  if (isBjj(sportType)) {
    const { weightClass, ageDivision = 'adult', belt = 'white' } = defaults
    return {
      id: newPlacingId(),
      variant: 'bjj',
      medal: '',
      divisionFormat: 'gi',
      // En la ficha se puede elegir «Absoluto», que aquí es una modalidad y no un peso.
      weightClass: BJJ_RESULT_WEIGHT_OPTIONS.some((o) => o.value === weightClass) ? weightClass : '',
      ageDivision,
      belt,
    }
  }
  const opts = getGenericCategoryOptions(sportType)
  return {
    id: newPlacingId(),
    variant: 'generic',
    medal: '',
    categoryKey: opts[0]?.value ?? 'open',
  }
}

export type TournamentStats = {
  /** Torneos con federación o nombre de evento */
  tournaments: number
  /** Total de resultados (medallas / posiciones) registrados */
  results: number
  gold: number
  silver: number
  bronze: number
  other: number
}

export function aggregateTournamentStats(
  entries: { results?: TournamentPlacing[]; achievements?: string; federation?: string; event_name?: string }[]
): TournamentStats {
  const out: TournamentStats = {
    tournaments: entries.filter((e) => (e.federation?.trim() || e.event_name?.trim())).length,
    results: 0,
    gold: 0,
    silver: 0,
    bronze: 0,
    other: 0,
  }

  for (const e of entries) {
    const rows = e.results ?? []
    for (const r of rows) {
      out.results += 1
      if (r.medal === 'gold') out.gold += 1
      else if (r.medal === 'silver') out.silver += 1
      else if (r.medal === 'bronze') out.bronze += 1
      else out.other += 1
    }
  }

  return out
}
