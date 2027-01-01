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
const INK = toRgb('#0f2730')
/** El fondo claro de la página, más oscuro que una hoja: si se lee aquí, se lee en todas partes. */
const LIGHT_BACKGROUND = toRgb('#e9eef1')
/** De noche la hoja es más clara que el fondo, así que manda ella. */
const DARK_BACKGROUND = toRgb('#132027')

/** Contraste mínimo de un texto normal (WCAG AA). */
const TEXT_CONTRAST = 4.5
/**
 * Con menos de esto contra el blanco, el color es muy claro (amarillo, lima, celeste): oscurecerlo
 * hasta que admita texto blanco lo volvería otro color, así que se deja igual y el texto va oscuro.
 */
const PALE_BELOW = 2.2
/** Casi blanco: como relleno no se distingue del fondo claro, y se usa el negro del texto. */
const INVISIBLE_BELOW = 1.2

/**
 * Tema con el color del club, en claro y en oscuro, como hoja de estilo. Va en un `<style>` que sale
 * del servidor: así la página se pinta de una vez con el color correcto y también lo toman los
 * diálogos y menús, que se montan fuera del contenido.
 *
 * El color se ajusta a cada fondo para que siempre se lea: `--primary` rellena botones, `--primary-text`
 * es el mismo tono para textos e íconos y `--primary-soft` marca lo seleccionado. Sin color propio, o
 * si el club prefiere el de ApexLeap, no devuelve nada y valen los de `globals.css`.
 */
export function clubThemeCss(primaryHex: string | null | undefined, useBrandForUi: boolean | null | undefined): string {
  const hex = normalizeClubPrimary(primaryHex)
  if (useBrandForUi === false || hex === DEFAULT_CLUB_PRIMARY) return ''
  // Negro puro es el valor con que nace una academia que aún no elige color: va la tinta de la app.
  const brand = hex === '#000000' ? INK : toRgb(hex)

  const onLight = contrast(brand, WHITE) < INVISIBLE_BELOW ? INK : brand
  const softOnLight = mix(onLight, WHITE, 0.9)
  const pale = contrast(onLight, WHITE) < PALE_BELOW
  const light = {
    fill: pale ? onLight : reach(onLight, BLACK, WHITE, TEXT_CONTRAST),
    on: pale ? INK : WHITE,
    text: reach(onLight, BLACK, luminance(softOnLight) < luminance(LIGHT_BACKGROUND) ? softOnLight : LIGHT_BACKGROUND, TEXT_CONTRAST),
    soft: softOnLight,
  }

  const softOnDark = mix(brand, DARK_BACKGROUND, 0.84)
  const fillOnDark = reach(brand, WHITE, DARK_BACKGROUND, 3)
  const dark = {
    fill: fillOnDark,
    on: contrast(WHITE, fillOnDark) >= TEXT_CONTRAST ? WHITE : reach(mix(fillOnDark, BLACK, 0.8), BLACK, fillOnDark, TEXT_CONTRAST),
    text: reach(brand, WHITE, luminance(softOnDark) > luminance(DARK_BACKGROUND) ? softOnDark : DARK_BACKGROUND, TEXT_CONTRAST),
    soft: softOnDark,
  }

  const rule = (selector: string, t: typeof light) =>
    `${selector}{--primary:${toHex(t.fill)};--primary-foreground:${toHex(t.on)};--primary-text:${toHex(t.text)};--primary-soft:${toHex(t.soft)};--ring:${toHex(t.text)}}`
  return rule('html:root', light) + rule('html.dark', dark)
}
