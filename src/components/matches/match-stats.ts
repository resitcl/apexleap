/** Estadísticas de un partido: qué se anota en cada deporte y cómo se llama lo que ya está guardado. */

export interface StatCol { key: string; label: string; abbr: string }

/** También le dicen a la lectura de imágenes qué buscar: cambiar un nombre aquí cambia lo que reconoce. */
const SPORT_STATS: Record<string, StatCol[]> = {
  basketball: [
    { key: 'pts2',     label: 'Puntos 2P', abbr: '2P' },
    { key: 'pts3',     label: 'Puntos 3P', abbr: '3P' },
    { key: 'ft',       label: 'Tiro libre', abbr: 'TL' },
    { key: 'reb_off',  label: 'Reb. Ofensivo', abbr: 'RO' },
    { key: 'reb_def',  label: 'Reb. Defensivo', abbr: 'RD' },
    { key: 'ast',      label: 'Asistencias', abbr: 'AS' },
    { key: 'stl',      label: 'Robos', abbr: 'RB' },
    { key: 'blk',      label: 'Tapones', abbr: 'TP' },
    { key: 'foul',     label: 'Faltas', abbr: 'FL' },
    { key: 'to',       label: 'Pérdidas', abbr: 'PE' },
  ],
  soccer: [
    { key: 'goal',        label: 'Goles',          abbr: 'G' },
    { key: 'assist',      label: 'Asistencias',    abbr: 'A' },
    { key: 'yellow_card', label: 'T. Amarilla',    abbr: 'TA' },
    { key: 'red_card',    label: 'T. Roja',        abbr: 'TR' },
    { key: 'save',        label: 'Atajadas (GK)',  abbr: 'AT' },
    { key: 'foul',        label: 'Faltas',         abbr: 'F' },
  ],
  futsal: [
    { key: 'goal',        label: 'Goles',          abbr: 'G' },
    { key: 'assist',      label: 'Asistencias',    abbr: 'A' },
    { key: 'yellow_card', label: 'T. Amarilla',    abbr: 'TA' },
    { key: 'red_card',    label: 'T. Roja',        abbr: 'TR' },
    { key: 'save',        label: 'Atajadas (GK)',  abbr: 'AT' },
  ],
  volleyball: [
    { key: 'attack_pt',  label: 'Puntos Ataque',  abbr: 'PA' },
    { key: 'serve_ace',  label: 'Aces',           abbr: 'AC' },
    { key: 'block_pt',   label: 'Puntos Bloqueo', abbr: 'PB' },
    { key: 'dig',        label: 'Recepciones',    abbr: 'RC' },
    { key: 'error',      label: 'Errores',        abbr: 'ER' },
  ],
  handball: [
    { key: 'goal',        label: 'Goles',          abbr: 'G' },
    { key: 'assist',      label: 'Asistencias',    abbr: 'A' },
    { key: 'save',        label: 'Atajadas (GK)',  abbr: 'AT' },
    { key: 'yellow_card', label: 'Amonest.',       abbr: 'AM' },
    { key: 'suspension',  label: '2 min',          abbr: '2M' },
    { key: 'red_card',    label: 'T. Roja',        abbr: 'TR' },
  ],
  generic: [
    { key: 'point',   label: 'Puntos',       abbr: 'PT' },
    { key: 'assist',  label: 'Asistencias',  abbr: 'A' },
    { key: 'foul',    label: 'Faltas',       abbr: 'F' },
  ],
}

export function getCols(sport: string | null | undefined): StatCol[] {
  if (!sport) return SPORT_STATS.generic
  const key = sport.toLowerCase()
  for (const [k, v] of Object.entries(SPORT_STATS)) {
    if (key.includes(k)) return v
  }
  return SPORT_STATS.generic
}

/** Nombre corto de cada estadística como título de columna, en el orden en que se leen. */
const STAT_NAMES: Record<string, string> = {
  minutes: 'Minutos',
  point: 'Puntos',
  points: 'Puntos',
  pts2: 'Puntos de 2',
  p2a: 'Intentos de 2',
  pts3: 'Puntos de 3',
  p3a: 'Intentos de 3',
  ft: 'Tiros libres',
  fta: 'Intentos libres',
  goal: 'Goles',
  attack_pt: 'Ataque',
  serve_ace: 'Saques directos',
  block_pt: 'Bloqueos',
  dig: 'Recepciones',
  rebound: 'Rebotes',
  reb_off: 'Rebotes ofensivos',
  reb_def: 'Rebotes defensivos',
  ast: 'Asistencias',
  assist: 'Asistencias',
  stl: 'Robos',
  blk: 'Tapones',
  to: 'Pérdidas',
  save: 'Atajadas',
  foul: 'Faltas',
  yellow_card: 'Amarillas',
  red_card: 'Rojas',
  suspension: 'Suspensiones',
  error: 'Errores',
  val: 'Valoración',
  plus_minus: 'Más/menos',
}

export const statName = (key: string) => STAT_NAMES[key] ?? key.replace(/_/g, ' ')

const ORDER = Object.keys(STAT_NAMES)
const position = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length)

export const sortStats = (keys: Iterable<string>) => [...new Set(keys)].sort((a, b) => position(a) - position(b))
