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

/** Variables CSS para alinear Tailwind `primary` / sidebar con la marca del club. */
export function dashboardBrandingCssVars(primaryHex: string): Record<string, string> {
  const p = normalizeClubPrimary(primaryHex)
  const fg = primaryForegroundForHex(p)
  return {
    '--primary': p,
    '--primary-foreground': fg,
    '--ring': p,
    '--sidebar-primary': p,
    '--sidebar-primary-foreground': fg,
    '--sidebar-ring': p,
  }
}

/**
 * Lee `clubs.settings.use_brand_primary_for_ui` (JSON).
 * Si falta la clave, se asume `true` (comportamiento histórico: color de marca en la UI).
 */
export function useBrandPrimaryFromClubSettings(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return true
  return (settings as Record<string, unknown>).use_brand_primary_for_ui !== false
}

/** Solo aplica variables de tema si el club eligió sustituir el verde por su color de marca. */
export function clubThemeBrandingVars(
  primaryHex: string | null | undefined,
  useBrandForUi: boolean | null | undefined,
): Record<string, string> {
  const on = useBrandForUi !== false
  if (!on) return {}
  return dashboardBrandingCssVars(normalizeClubPrimary(primaryHex))
}
