// ─── Sport-specific field definitions ────────────────────────────────────────
// Each club's sport_type maps to a set of dynamic fields stored in technical_meta JSONB.
// Following the project rule: NO sport-specific DB tables, use JSONB meta fields.

import { BJJ_BELTS } from '@/lib/belt-progression'
import type { TournamentPlacing } from '@/lib/martial-arts-tournament-results'
import { tournamentIdIn } from '@/lib/smoothcomp'
import { sportName } from '@/lib/sport-vocab'

export type { TournamentPlacing } from '@/lib/martial-arts-tournament-results'

export type FieldType = 'select' | 'number' | 'text' | 'multiselect'

export interface SportField {
  key: string
  label: string
  type: FieldType
  /** Con `group`, la lista se muestra separada por ese título. */
  options?: { value: string; label: string; group?: string }[]
  placeholder?: string
  required?: boolean
  min?: number
  max?: number
  helpText?: string
}

export interface SportConfig {
  label: string
  fields: SportField[]
  hideJerseyNumber?: boolean
}

// ─── Belt / ranking systems per discipline ───────────────────────────────────

const BJJ_STRIPES = [
  { value: '0', label: 'Sin grados' },
  { value: '1', label: '1 grado' },
  { value: '2', label: '2 grados' },
  { value: '3', label: '3 grados' },
  { value: '4', label: '4 grados' },
]

const KARATE_BELTS = [
  { value: 'white', label: 'Blanco (9° Kyu)' },
  { value: 'yellow', label: 'Amarillo (8° Kyu)' },
  { value: 'orange', label: 'Naranja (7° Kyu)' },
  { value: 'green', label: 'Verde (6° Kyu)' },
  { value: 'blue', label: 'Azul (5° Kyu)' },
  { value: 'blue_adv', label: 'Azul avanzado (4° Kyu)' },
  { value: 'brown', label: 'Marrón (3°-1° Kyu)' },
  { value: 'black_1dan', label: 'Negro 1° Dan' },
  { value: 'black_2dan', label: 'Negro 2° Dan' },
  { value: 'black_3dan', label: 'Negro 3° Dan' },
  { value: 'black_4dan', label: 'Negro 4° Dan' },
  { value: 'black_5dan', label: 'Negro 5° Dan' },
]

const TAEKWONDO_BELTS = [
  { value: 'white', label: 'Blanco (10° Gup)' },
  { value: 'white_yellow', label: 'Blanco-Amarillo (9° Gup)' },
  { value: 'yellow', label: 'Amarillo (8° Gup)' },
  { value: 'yellow_green', label: 'Amarillo-Verde (7° Gup)' },
  { value: 'green', label: 'Verde (6° Gup)' },
  { value: 'green_blue', label: 'Verde-Azul (5° Gup)' },
  { value: 'blue', label: 'Azul (4° Gup)' },
  { value: 'blue_red', label: 'Azul-Rojo (3° Gup)' },
  { value: 'red', label: 'Rojo (2° Gup)' },
  { value: 'red_black', label: 'Rojo-Negro (1° Gup)' },
  { value: 'black_1dan', label: 'Negro 1° Dan' },
  { value: 'black_2dan', label: 'Negro 2° Dan' },
  { value: 'black_3dan', label: 'Negro 3° Dan' },
  { value: 'black_4dan', label: 'Negro 4° Dan' },
  { value: 'black_5dan', label: 'Negro 5° Dan' },
]

const JUDO_BELTS = [
  { value: 'white', label: 'Blanco (6° Kyu)' },
  { value: 'yellow', label: 'Amarillo (5° Kyu)' },
  { value: 'orange', label: 'Naranja (4° Kyu)' },
  { value: 'green', label: 'Verde (3° Kyu)' },
  { value: 'blue', label: 'Azul (2° Kyu)' },
  { value: 'brown', label: 'Marrón (1° Kyu)' },
  { value: 'black_1dan', label: 'Negro 1° Dan' },
  { value: 'black_2dan', label: 'Negro 2° Dan' },
  { value: 'black_3dan', label: 'Negro 3° Dan' },
  { value: 'black_4dan', label: 'Negro 4° Dan' },
  { value: 'black_5dan', label: 'Negro 5° Dan' },
]

// ─── IBJJF weight classes (Adult, Gi) ───────────────────────────────────────
const BJJ_WEIGHT_CLASSES = [
  { value: 'rooster', label: 'Gallo (hasta 57,5 kg)' },
  { value: 'light_feather', label: 'Pluma ligero (hasta 64 kg)' },
  { value: 'feather', label: 'Pluma (hasta 70 kg)' },
  { value: 'light', label: 'Leve (hasta 76 kg)' },
  { value: 'middle', label: 'Medio (hasta 82,3 kg)' },
  { value: 'medium_heavy', label: 'Medio pesado (hasta 88,3 kg)' },
  { value: 'heavy', label: 'Pesado (hasta 94,3 kg)' },
  { value: 'super_heavy', label: 'Superpesado (hasta 100,5 kg)' },
  { value: 'ultra_heavy', label: 'Ultrapesado (más de 100,5 kg)' },
  { value: 'open_class', label: 'Absoluto' },
]

// ─── IJF / Judo weight classes (Senior) ─────────────────────────────────────
const JUDO_WEIGHT_CLASSES = [
  { value: '60', label: 'Hasta 60 kg' },
  { value: '66', label: 'Hasta 66 kg' },
  { value: '73', label: 'Hasta 73 kg' },
  { value: '81', label: 'Hasta 81 kg' },
  { value: '90', label: 'Hasta 90 kg' },
  { value: '100', label: 'Hasta 100 kg' },
  { value: '100plus', label: 'Más de 100 kg' },
]

// ─── WT / Taekwondo weight classes (Senior) ─────────────────────────────────
const TKD_WEIGHT_CLASSES = [
  { value: '54', label: 'Hasta 54 kg' },
  { value: '58', label: 'Hasta 58 kg' },
  { value: '63', label: 'Hasta 63 kg' },
  { value: '68', label: 'Hasta 68 kg' },
  { value: '74', label: 'Hasta 74 kg' },
  { value: '80', label: 'Hasta 80 kg' },
  { value: '87', label: 'Hasta 87 kg' },
  { value: '87plus', label: 'Más de 87 kg' },
]

// ─── WKF / Karate weight classes (Senior) ───────────────────────────────────
const KARATE_WEIGHT_CLASSES = [
  { value: '60', label: 'Hasta 60 kg' },
  { value: '67', label: 'Hasta 67 kg' },
  { value: '75', label: 'Hasta 75 kg' },
  { value: '84', label: 'Hasta 84 kg' },
  { value: '84plus', label: 'Más de 84 kg' },
]

// ─── Generic combat weight classes (Boxing, MMA, Muay Thai, Kickboxing) ─────
const COMBAT_WEIGHT_CLASSES = [
  { value: 'strawweight', label: 'Paja (hasta 52,2 kg)' },
  { value: 'flyweight', label: 'Mosca (hasta 56,7 kg)' },
  { value: 'bantamweight', label: 'Gallo (hasta 61,2 kg)' },
  { value: 'featherweight', label: 'Pluma (hasta 65,8 kg)' },
  { value: 'lightweight', label: 'Ligero (hasta 70,3 kg)' },
  { value: 'welterweight', label: 'Wélter (hasta 77,1 kg)' },
  { value: 'middleweight', label: 'Medio (hasta 83,9 kg)' },
  { value: 'light_heavyweight', label: 'Semipesado (hasta 93 kg)' },
  { value: 'heavyweight', label: 'Pesado (hasta 120,2 kg)' },
  { value: 'super_heavyweight', label: 'Superpesado (más de 120,2 kg)' },
]

const COMBAT_LEVEL = [
  { value: 'beginner', label: 'Principiante' },
  { value: 'intermediate', label: 'Intermedio' },
  { value: 'advanced', label: 'Avanzado' },
  { value: 'competitor', label: 'Competidor' },
  { value: 'professional', label: 'Profesional' },
]

const STANCE_OPTIONS = [
  { value: 'orthodox', label: 'Ortodoxo' },
  { value: 'southpaw', label: 'Zurdo' },
  { value: 'switch', label: 'Cambia de guardia' },
]

const FOOTBALL_POSITIONS = [
  { value: 'gk', label: 'Portero' },
  { value: 'cb', label: 'Defensa central' },
  { value: 'rb', label: 'Lateral derecho' },
  { value: 'lb', label: 'Lateral izquierdo' },
  { value: 'cdm', label: 'Mediocampista defensivo' },
  { value: 'cm', label: 'Mediocampista central' },
  { value: 'cam', label: 'Mediocampista ofensivo' },
  { value: 'rw', label: 'Extremo derecho' },
  { value: 'lw', label: 'Extremo izquierdo' },
  { value: 'st', label: 'Delantero centro' },
  { value: 'cf', label: 'Media punta' },
]

const DOMINANT_FOOT = [
  { value: 'right', label: 'Derecho' },
  { value: 'left', label: 'Izquierdo' },
  { value: 'both', label: 'Ambidiestro' },
]

const BASKETBALL_POSITIONS = [
  { value: 'pg', label: 'Base' },
  { value: 'sg', label: 'Escolta' },
  { value: 'sf', label: 'Alero' },
  { value: 'pf', label: 'Ala-pívot' },
  { value: 'c', label: 'Pívot' },
]

const VOLLEYBALL_POSITIONS = [
  { value: 'setter', label: 'Armador' },
  { value: 'outside_hitter', label: 'Punta' },
  { value: 'middle_blocker', label: 'Central' },
  { value: 'opposite', label: 'Opuesto' },
  { value: 'libero', label: 'Líbero' },
]

const DOMINANT_HAND = [
  { value: 'right', label: 'Derecha' },
  { value: 'left', label: 'Izquierda' },
  { value: 'both', label: 'Ambidiestro' },
]

const SWIMMING_STROKES = [
  { value: 'freestyle', label: 'Estilo libre' },
  { value: 'backstroke', label: 'Espalda' },
  { value: 'breaststroke', label: 'Pecho' },
  { value: 'butterfly', label: 'Mariposa' },
  { value: 'medley', label: 'Combinado' },
]

const YOGA_STYLES = [
  { value: 'hatha', label: 'Hatha' },
  { value: 'vinyasa', label: 'Vinyasa' },
  { value: 'ashtanga', label: 'Ashtanga' },
  { value: 'yin', label: 'Yin' },
  { value: 'bikram', label: 'Bikram' },
  { value: 'kundalini', label: 'Kundalini' },
  { value: 'restorative', label: 'Restaurativo' },
  { value: 'power', label: 'Power' },
]

const YOGA_LEVELS = [
  { value: 'beginner', label: 'Principiante' },
  { value: 'intermediate', label: 'Intermedio' },
  { value: 'advanced', label: 'Avanzado' },
  { value: 'instructor', label: 'Instructor' },
]

const CROSSFIT_LEVELS = [
  { value: 'beginner', label: 'Principiante' },
  { value: 'scaled', label: 'Escalado' },
  { value: 'rx', label: 'RX' },
  { value: 'competitor', label: 'Competidor' },
]

const TENNIS_PLAY_STYLE = [
  { value: 'baseline', label: 'Fondo de cancha' },
  { value: 'serve_volley', label: 'Saque y red' },
  { value: 'all_court', label: 'Completo' },
]

// ─── Academias de artes marciales (torneos / federaciones, no récord V-D tipo boxeo) ─
/** Deportes de academia de AM: excluye clubes de equipo y Boxeo (récord de peleas). */
export const MARTIAL_ARTS_ACADEMY_SPORTS = [
  'Jiu-Jitsu',
  'Karate',
  'Taekwondo',
  'Judo',
  'Muay Thai',
  'MMA',
  'Kickboxing',
  'Lucha',
] as const

export type MartialArtsAcademySport = (typeof MARTIAL_ARTS_ACADEMY_SPORTS)[number]

export function isMartialArtsAcademySport(sportType: string | null | undefined): boolean {
  if (!sportType) return false
  return (MARTIAL_ARTS_ACADEMY_SPORTS as readonly string[]).includes(sportName(sportType))
}

/** Entrada en technical_meta.tournament_history */
export type TournamentHistoryEntry = {
  id: string
  federation: string
  event_name: string
  date?: string
  /** Resultados estructurados (medalla, categoría, cinturón, etc.) */
  results?: TournamentPlacing[]
  /** Texto libre legacy (antes de selectores) */
  achievements?: string
  notes?: string
  /** Su página en Smoothcomp, si se marcó desde la lista de campeonatos. */
  url?: string
}

/** Valor de select cuando el usuario escribe una federación a mano */
export const MARTIAL_ARTS_FEDERATION_OTHER = '__other__'

const FEDERATIONS_BY_SPORT: Record<string, { value: string; label: string }[]> = {
  'Jiu-Jitsu': [
    { value: 'IBJJF', label: 'IBJJF' },
    { value: 'AJP', label: 'AJP (Abu Dhabi Jiu-Jitsu Pro)' },
    { value: 'ADCC', label: 'ADCC' },
    { value: 'UAEJJF', label: 'UAEJJF' },
    { value: 'JiuJitsu_FEST', label: 'Jiu-Jitsu FEST' },
    { value: 'Open_Chile', label: 'Open Chile' },
    { value: 'Torneo_Kimura', label: 'Torneo Kimura' },
    { value: 'Copa_Local', label: 'Copa / torneo local' },
  ],
  Karate: [
    { value: 'WKF', label: 'WKF' },
    { value: 'WKF_Chile', label: 'WKF Chile' },
    { value: 'JKA', label: 'JKA' },
    { value: 'SKIF', label: 'SKIF' },
    { value: 'Kyokushin', label: 'Kyokushin / knockdown' },
  ],
  Taekwondo: [
    { value: 'WT', label: 'WT (World Taekwondo)' },
    { value: 'Panam', label: 'Panamericano / regional' },
    { value: 'Chile_TKD', label: 'Federación Chile Taekwondo' },
    { value: 'Open', label: 'Open nacional' },
  ],
  Judo: [
    { value: 'IJF', label: 'IJF' },
    { value: 'Panam_Judo', label: 'Panamericano / regional' },
    { value: 'FECHJU', label: 'Federación Chilena de Judo' },
    { value: 'Copa_Judo', label: 'Copa / selectivo' },
  ],
  'Muay Thai': [
    { value: 'WMC', label: 'WMC' },
    { value: 'IFMA', label: 'IFMA' },
    { value: 'Nacional_MT', label: 'Torneo nacional' },
    { value: 'Interclub', label: 'Interclub / regional' },
  ],
  MMA: [
    { value: 'UFC', label: 'UFC (referencia)' },
    { value: 'Bellator', label: 'Bellator' },
    { value: 'Regional_AM', label: 'Promoción regional / amateur' },
    { value: 'LFA', label: 'LFA / similar' },
  ],
  Kickboxing: [
    { value: 'WAKO', label: 'WAKO' },
    { value: 'ISKA', label: 'ISKA' },
    { value: 'WKC', label: 'WKC' },
    { value: 'Nacional_KB', label: 'Torneo nacional' },
  ],
  Lucha: [
    { value: 'UWW', label: 'UWW / estilo libre' },
    { value: 'Panam_Lucha', label: 'Panamericano / regional' },
    { value: 'Fechlde', label: 'Federación Chile lucha' },
    { value: 'Universitario', label: 'Universitario / escolar' },
  ],
}

/** Opciones de federación/circuito para el selector (incluye “Otra”). */
export function getMartialArtsFederationOptions(sportType: string): { value: string; label: string }[] {
  const list = FEDERATIONS_BY_SPORT[sportName(sportType)] ?? FEDERATIONS_BY_SPORT['Jiu-Jitsu']
  return [...list, { value: MARTIAL_ARTS_FEDERATION_OTHER, label: 'Otra federación / circuito' }]
}

function parseResultsArray(raw: unknown): TournamentPlacing[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const out: TournamentPlacing[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const id = typeof r.id === 'string' && r.id ? r.id : undefined
    if (!id) continue
    const variant = r.variant === 'generic' ? 'generic' : 'bjj'
    out.push({
      id,
      variant,
      medal: (r.medal as TournamentPlacing['medal']) || 'participant',
      divisionFormat: r.divisionFormat as TournamentPlacing['divisionFormat'],
      weightClass: r.weightClass != null ? String(r.weightClass) : undefined,
      ageDivision: r.ageDivision != null ? String(r.ageDivision) : undefined,
      belt: r.belt != null ? String(r.belt) : undefined,
      categoryKey: r.categoryKey != null ? String(r.categoryKey) : undefined,
    })
  }
  return out.length > 0 ? out : undefined
}

export function parseTournamentHistory(meta: Record<string, unknown> | null | undefined): TournamentHistoryEntry[] {
  const raw = meta?.tournament_history
  if (!Array.isArray(raw)) return []
  const out: TournamentHistoryEntry[] = []
  raw.forEach((item, i) => {
    if (!item || typeof item !== 'object') return
    const o = item as Record<string, unknown>
    const achievements =
      o.achievements != null && String(o.achievements) !== '' ? String(o.achievements) : undefined
    out.push({
      id: typeof o.id === 'string' && o.id ? o.id : `th-${i}`,
      federation: String(o.federation ?? ''),
      event_name: String(o.event_name ?? ''),
      date: o.date != null && String(o.date) !== '' ? String(o.date) : undefined,
      results: parseResultsArray(o.results),
      achievements,
      notes: o.notes != null && String(o.notes) !== '' ? String(o.notes) : undefined,
      url: tournamentIdIn(o.url) ? String(o.url) : undefined,
    })
  })
  return out
}

export function cleanTournamentHistoryEntries(entries: TournamentHistoryEntry[]): TournamentHistoryEntry[] | null {
  const cleaned = entries.filter((e) => {
    const legacy = (e.achievements?.trim() ?? '').length > 0
    const hasResults = (e.results?.length ?? 0) > 0
    const has =
      e.federation.trim() ||
      e.event_name.trim() ||
      legacy ||
      hasResults ||
      (e.date && e.date.trim()) ||
      (e.notes && e.notes.trim())
    return has
  })
  return cleaned.length > 0 ? cleaned : null
}

// ─── Sport configurations ────────────────────────────────────────────────────

export const SPORT_CONFIGS: Record<string, SportConfig> = {
  'Jiu-Jitsu': {
    label: 'Jiu-Jitsu',
    hideJerseyNumber: true,
    fields: [
      { key: 'belt', label: 'Cinturón', type: 'select', options: BJJ_BELTS, required: true },
      { key: 'stripes', label: 'Grados', type: 'select', options: BJJ_STRIPES },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: BJJ_WEIGHT_CLASSES },
    ],
  },

  'Muay Thai': {
    label: 'Muay Thai',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: COMBAT_WEIGHT_CLASSES },
      { key: 'stance', label: 'Guardia', type: 'select', options: STANCE_OPTIONS },
    ],
  },

  'Boxeo': {
    label: 'Boxeo',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: COMBAT_WEIGHT_CLASSES },
      { key: 'stance', label: 'Guardia', type: 'select', options: STANCE_OPTIONS },
      { key: 'fights', label: 'Récord', type: 'text', placeholder: 'Ej.: 12-3-1', helpText: 'Victorias, derrotas y empates' },
    ],
  },

  'MMA': {
    label: 'MMA',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: COMBAT_WEIGHT_CLASSES },
      { key: 'stance', label: 'Guardia', type: 'select', options: STANCE_OPTIONS },
      { key: 'base_art', label: 'Arte marcial de base', type: 'text', placeholder: 'Ej.: jiu-jitsu, lucha, muay thai' },
    ],
  },

  'Karate': {
    label: 'Karate',
    hideJerseyNumber: true,
    fields: [
      { key: 'belt', label: 'Cinturón', type: 'select', options: KARATE_BELTS, required: true },
      { key: 'style', label: 'Estilo', type: 'text', placeholder: 'Ej.: Shotokan, Goju-Ryu, Kyokushin' },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: KARATE_WEIGHT_CLASSES },
      { key: 'kata_level', label: 'Nivel de kata', type: 'text', placeholder: 'Ej.: Heian Shodan, Bassai Dai' },
    ],
  },

  'Taekwondo': {
    label: 'Taekwondo',
    hideJerseyNumber: true,
    fields: [
      { key: 'belt', label: 'Cinturón', type: 'select', options: TAEKWONDO_BELTS, required: true },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: TKD_WEIGHT_CLASSES },
      { key: 'poomsae_level', label: 'Nivel de poomsae', type: 'text', placeholder: 'Ej.: Taegeuk Il Jang' },
    ],
  },

  'Judo': {
    label: 'Judo',
    hideJerseyNumber: true,
    fields: [
      { key: 'belt', label: 'Cinturón', type: 'select', options: JUDO_BELTS, required: true },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: JUDO_WEIGHT_CLASSES },
      { key: 'tokui_waza', label: 'Técnica favorita', type: 'text', placeholder: 'Ej.: Osoto-gari, Seoi-nage' },
    ],
  },

  'Kickboxing': {
    label: 'Kickboxing',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: COMBAT_WEIGHT_CLASSES },
      { key: 'stance', label: 'Guardia', type: 'select', options: STANCE_OPTIONS },
    ],
  },

  'Lucha': {
    label: 'Lucha',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'weight_class', label: 'Categoría de peso', type: 'select', options: COMBAT_WEIGHT_CLASSES },
      { key: 'stance', label: 'Guardia', type: 'select', options: STANCE_OPTIONS },
    ],
  },

  'Fútbol': {
    label: 'Fútbol',
    hideJerseyNumber: false,
    fields: [
      { key: 'preferred_positions', label: 'Posiciones', type: 'multiselect', options: FOOTBALL_POSITIONS, helpText: 'Elige una o más' },
      { key: 'dominant_foot', label: 'Pie dominante', type: 'select', options: DOMINANT_FOOT },
      { key: 'height_cm', label: 'Altura (cm)', type: 'number', placeholder: 'Ej.: 175', min: 100, max: 230 },
      { key: 'weight_kg', label: 'Peso (kg)', type: 'number', placeholder: 'Ej.: 70', min: 30, max: 200 },
    ],
  },

  'Básquetbol': {
    label: 'Básquetbol',
    hideJerseyNumber: false,
    fields: [
      { key: 'preferred_positions', label: 'Posiciones', type: 'multiselect', options: BASKETBALL_POSITIONS, helpText: 'Elige una o más' },
      { key: 'dominant_hand', label: 'Mano dominante', type: 'select', options: DOMINANT_HAND },
      { key: 'height_cm', label: 'Altura (cm)', type: 'number', placeholder: 'Ej.: 185', min: 100, max: 250 },
      { key: 'wingspan_cm', label: 'Envergadura (cm)', type: 'number', placeholder: 'Ej.: 190', min: 100, max: 260 },
    ],
  },

  'Vóley': {
    label: 'Vóley',
    hideJerseyNumber: false,
    fields: [
      { key: 'preferred_positions', label: 'Posiciones', type: 'multiselect', options: VOLLEYBALL_POSITIONS, helpText: 'Elige una o más' },
      { key: 'dominant_hand', label: 'Mano dominante', type: 'select', options: DOMINANT_HAND },
      { key: 'height_cm', label: 'Altura (cm)', type: 'number', placeholder: 'Ej.: 180', min: 100, max: 230 },
      { key: 'reach_cm', label: 'Alcance (cm)', type: 'number', placeholder: 'Ej.: 310', min: 200, max: 400, helpText: 'Alcance máximo con un brazo' },
    ],
  },

  'Natación': {
    label: 'Natación',
    hideJerseyNumber: true,
    fields: [
      { key: 'specialties', label: 'Estilos', type: 'multiselect', options: SWIMMING_STROKES, helpText: 'Elige uno o más' },
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'best_event', label: 'Mejor prueba', type: 'text', placeholder: 'Ej.: 100 m libre, 200 m mariposa' },
      { key: 'best_time', label: 'Mejor tiempo', type: 'text', placeholder: 'Ej.: 1:02.34' },
    ],
  },

  'Tenis': {
    label: 'Tenis',
    hideJerseyNumber: true,
    fields: [
      { key: 'dominant_hand', label: 'Mano dominante', type: 'select', options: DOMINANT_HAND },
      { key: 'play_style', label: 'Estilo de juego', type: 'select', options: TENNIS_PLAY_STYLE },
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'ranking', label: 'Ranking', type: 'text', placeholder: 'Ej.: 4.5 UTR' },
      { key: 'backhand', label: 'Revés', type: 'select', options: [{ value: 'one_hand', label: 'Una mano' }, { value: 'two_hands', label: 'Dos manos' }] },
    ],
  },

  'Yoga': {
    label: 'Yoga',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: YOGA_LEVELS },
      { key: 'preferred_styles', label: 'Estilos preferidos', type: 'multiselect', options: YOGA_STYLES },
      { key: 'practice_years', label: 'Años de práctica', type: 'number', placeholder: 'Ej.: 3', min: 0, max: 50 },
      { key: 'injuries_limitations', label: 'Lesiones o limitaciones', type: 'text', placeholder: 'Ej.: Dolor lumbar, rodilla derecha' },
    ],
  },

  'Crossfit': {
    label: 'Crossfit',
    hideJerseyNumber: true,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: CROSSFIT_LEVELS },
      { key: 'experience_years', label: 'Años de experiencia', type: 'number', placeholder: 'Ej.: 2', min: 0, max: 30 },
      { key: 'height_cm', label: 'Altura (cm)', type: 'number', placeholder: 'Ej.: 175', min: 100, max: 230 },
      { key: 'weight_kg', label: 'Peso (kg)', type: 'number', placeholder: 'Ej.: 80', min: 30, max: 200 },
      { key: 'pr_notes', label: 'Mejores marcas', type: 'text', placeholder: 'Ej.: sentadilla 120 kg, Fran 3:15' },
    ],
  },

  'Otro': {
    label: 'Otro',
    hideJerseyNumber: false,
    fields: [
      { key: 'level', label: 'Nivel', type: 'select', options: COMBAT_LEVEL },
      { key: 'specialty', label: 'Especialidad', type: 'text', placeholder: 'Ej.: preparación física' },
    ],
  },
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getSportConfig(sportType: string | null | undefined): SportConfig | null {
  if (!sportType) return null
  return SPORT_CONFIGS[sportName(sportType)] ?? null
}

export function getSportFieldLabel(sportType: string | null | undefined, key: string): string {
  const config = getSportConfig(sportType)
  if (!config) return key
  const field = config.fields.find((f) => f.key === key)
  return field?.label ?? key
}

export function getSportFieldDisplayValue(
  sportType: string | null | undefined,
  key: string,
  value: unknown
): string {
  const config = getSportConfig(sportType)
  if (!config) return String(value ?? '')

  const field = config.fields.find((f) => f.key === key)
  if (!field) return String(value ?? '')

  if (field.type === 'select' && field.options) {
    const opt = field.options.find((o) => o.value === value)
    return opt?.label ?? String(value ?? '')
  }

  if (field.type === 'multiselect' && field.options && Array.isArray(value)) {
    return (value as string[])
      .map((v) => field.options!.find((o) => o.value === v)?.label ?? v)
      .join(', ')
  }

  return String(value ?? '')
}
