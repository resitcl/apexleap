/** Normaliza color de marca del club (#RRGGBB) para CSS y contrastes. */

const HEX6 = /^#([0-9A-Fa-f]{6})$/
const HEX3 = /^#([0-9A-Fa-f]{3})$/

export const DEFAULT_CLUB_PRIMARY = '#34d399'

export function normalizeClubPrimary(input: string | null | undefined, fallback = DEFAULT_CLUB_PRIMARY): string {
  if (!input || typeof input !== 'string') return fallback
  const t = input.trim()
  let m = t.match(HEX6)
  if (m) return `#${m[1].toLowerCase()}`
  m = t.match(HEX3)
  if (m) {
    const s = m[1].toLowerCase()
    return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`
  }
  return fallback
}

/**
 * Contraste mínimo (WCAG) para dejar texto blanco sobre la marca. En 3:1 los rojos y azules intensos
 * siguen en blanco; verdes claros, naranjos y amarillos pasan a negro (el verde por defecto daba 1,9:1).
 */
const MIN_WHITE_CONTRAST = 3

/** Contraste legible sobre el color de marca (botones, sidebar). */
export function primaryForegroundForHex(hex: string): '#000000' | '#ffffff' {
  const m = hex.replace('#', '')
  if (m.length !== 6) return '#000000'
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const contrastWithWhite = 1.05 / (luminance + 0.05)
  return contrastWithWhite >= MIN_WHITE_CONTRAST ? '#ffffff' : '#000000'
}

/**
 * Lee `clubs.settings.use_brand_primary_for_ui` (JSON).
 * Si falta la clave, se asume `true` (comportamiento histórico: color de marca en la UI).
 */
export function useBrandPrimaryFromClubSettings(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return true
  return (settings as Record<string, unknown>).use_brand_primary_for_ui !== false
}

type Rgb = [number, number, number]

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const toHex = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
const mix = (a: Rgb, b: Rgb, amount: number) => a.map((v, i) => Math.round(v + (b[i] - v) * amount)) as Rgb

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Acerca `color` a `target` lo justo para llegar al contraste `min` contra `against`. */
function reach(color: Rgb, target: Rgb, against: Rgb, min: number): Rgb {
  for (let amount = 0; amount < 1; amount += 0.02) {
    const candidate = mix(color, target, amount)
    if (contrast(candidate, against) >= min) return candidate
  }
  return target
}

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]
const GRAY: Rgb = [128, 128, 128]
/** Verde de ApexLeap: el color de una academia que prefiere el de la app. */
const APP_BRAND = '#08724f'

/** Contraste mínimo de un texto normal (WCAG AA). */
const TEXT_CONTRAST = 4.5
/**
 * Con menos de esto contra el blanco, el color es muy claro (amarillo, lima, celeste): oscurecerlo
 * hasta que admita texto blanco lo volvería otro color, así que se deja igual y el texto va oscuro.
 */
const PALE_BELOW = 2.2
/** Casi blanco: como relleno no se distingue de una hoja, y se usa el negro del texto. */
const INVISIBLE_BELOW = 1.2
/** Naranjo, celeste o lima: oscurecidos para letra blanca quedan café o barrosos. Como ambiente van vivos, con letra oscura. */
const BRIGHT_BELOW = 3.2
/** Casi negro: se aclara un poco para que el ambiente tenga luz y no sea un plano apagado. */
const NEAR_BLACK = 0.012

/**
 * Hacia dónde gira el tono donde da la luz. Un azul se abre al celeste, un verde al turquesa y un rojo al
 * frambuesa: siempre lejos del amarillo, que oscuro se ve café. Un color vivo es al revés, y un gris no gira.
 */
function lightTurn([r, g, b]: Rgb) {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range < 12) return 0
  const hue = ((max === r ? (g - b) / range : max === g ? (b - r) / range + 2 : (r - g) / range + 4) * 60 + 360) % 360
  if (contrast([r, g, b], WHITE) < BRIGHT_BELOW) return hue < 50 || hue > 245 ? 14 : -14
  if (hue < 40 || hue > 330) return -22
  if (hue < 80) return 0
  return hue < 180 || hue > 250 ? 26 : -26
}

const darkest = (a: Rgb, b: Rgb) => (luminance(a) < luminance(b) ? a : b)
const lightest = (a: Rgb, b: Rgb) => (luminance(a) > luminance(b) ? a : b)

/**
 * Todos los colores de la app a partir del de la academia, en claro y en oscuro. Cada uno se ajusta a su
 * fondo para que siempre se lea.
 *
 * - `stage`: el ambiente, es decir el menú y la parte alta de cada página. `glow` es su parte con más luz y
 *   `deep` la más profunda; `on-stage` es la letra que va encima.
 * - `primary`: botones y selección sobre la hoja. `primary-text` es el mismo tono para textos.
 * - Los grises llevan un poco del color de la academia, para que todo se vea de una pieza.
 */
export function clubPalette(hex: string) {
  const brand = toRgb(hex)
  const calm = mix(brand, GRAY, 0.55)

  const ink = reach(mix(calm, BLACK, 0.72), BLACK, WHITE, 15)
  const tint = mix(calm, WHITE, 0.92)
  const solid = contrast(brand, WHITE) < INVISIBLE_BELOW ? ink : brand
  const pale = contrast(solid, WHITE) < PALE_BELOW
  const soft = mix(solid, WHITE, 0.88)

  const lit = luminance(solid) < NEAR_BLACK ? mix(solid, WHITE, 0.24) : solid
  const bright = contrast(solid, WHITE) < BRIGHT_BELOW
  const glow = bright ? mix(solid, WHITE, 0.22) : reach(lit, BLACK, WHITE, 4.9)
  const stage = bright ? solid : reach(mix(glow, BLACK, 0.24), BLACK, WHITE, 7.5)
  const deep = bright ? mix(solid, BLACK, 0.06) : mix(stage, BLACK, 0.42)

  const light = {
    primary: pale ? solid : reach(solid, BLACK, WHITE, TEXT_CONTRAST),
    'primary-foreground': pale ? ink : WHITE,
    'primary-text': reach(solid, BLACK, darkest(soft, tint), TEXT_CONTRAST),
    'primary-soft': soft,
    stage, 'stage-glow': glow, 'stage-deep': deep, 'on-stage': bright ? ink : WHITE,
    foreground: ink,
    background: tint,
    muted: tint,
    accent: mix(calm, WHITE, 0.945),
    border: mix(calm, WHITE, 0.82),
    row: mix(calm, WHITE, 0.87),
    input: mix(calm, WHITE, 0.64),
    'muted-foreground': reach(mix(ink, WHITE, 0.36), BLACK, tint, 5.6),
    'subtle-foreground': reach(mix(ink, WHITE, 0.44), BLACK, tint, 4.6),
  }

  const card = mix(calm, BLACK, 0.76)
  const softOnDark = mix(brand, card, 0.8)
  const fill = reach(brand, WHITE, card, 3)
  const stageOnDark = reach(mix(lit, BLACK, 0.52), BLACK, WHITE, 9.5)
  const dark = {
    primary: fill,
    'primary-foreground': contrast(WHITE, fill) >= TEXT_CONTRAST ? WHITE : reach(mix(fill, BLACK, 0.8), BLACK, fill, TEXT_CONTRAST),
    'primary-text': reach(brand, WHITE, lightest(softOnDark, card), TEXT_CONTRAST),
    'primary-soft': softOnDark,
    stage: stageOnDark, 'stage-glow': reach(mix(lit, BLACK, 0.34), BLACK, WHITE, 6), 'stage-deep': mix(stageOnDark, BLACK, 0.45), 'on-stage': WHITE,
    foreground: mix(calm, WHITE, 0.93),
    background: mix(calm, BLACK, 0.9),
    canvas: mix(calm, BLACK, 0.85),
    card,
    popover: mix(calm, BLACK, 0.7),
    muted: mix(calm, BLACK, 0.7),
    accent: mix(calm, BLACK, 0.73),
    border: mix(calm, BLACK, 0.6),
    row: mix(calm, BLACK, 0.7),
    input: mix(calm, BLACK, 0.42),
    'muted-foreground': reach(mix(calm, WHITE, 0.55), WHITE, card, 6.5),
    'subtle-foreground': reach(mix(calm, WHITE, 0.4), WHITE, card, 5),
  }
  return { light: inHex(light), dark: inHex(dark) }
}

const inHex = (colors: Record<string, Rgb>) =>
  Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, toHex(color)]))

/**
 * La paleta de la academia como hoja de estilo. Va en un `<style>` que sale del servidor: así la página se
 * pinta de una vez con el color correcto y también lo toman los diálogos y menús, que se montan fuera del
 * contenido.
 */
export function clubThemeCss(primaryHex: string | null | undefined, useBrandForUi: boolean | null | undefined): string {
  const hex = normalizeClubPrimary(primaryHex)
  const brand = useBrandForUi === false || hex === DEFAULT_CLUB_PRIMARY ? APP_BRAND : hex
  const { light, dark } = clubPalette(brand)
  const turn = lightTurn(toRgb(brand))
  const rule = (selector: string, colors: Record<string, string>) =>
    `${selector}{${Object.entries(colors).map(([name, value]) => `--${name}:${value}`).join(';')}}`
  return rule('html:root', { ...light, 'stage-turn': String(turn) }) + rule('html.dark', dark)
}
