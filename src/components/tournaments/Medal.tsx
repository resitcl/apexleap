import type { MedalTier } from '@/lib/martial-arts-tournament-results'

/** Colores reales de las medallas. Como los de los cinturones, no salen de la paleta de la app. */
const COLOR: Partial<Record<string, string>> = { gold: '#D9A514', silver: '#A3A9B2', bronze: '#B0703C' }

/** Adorno junto a un resultado que ya está escrito. Quien no sacó medalla lleva solo el borde. */
export function Medal({ tier }: { tier: MedalTier | '' }) {
  const color = COLOR[tier]
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full border" style={color ? { backgroundColor: color, borderColor: color } : undefined} />
}
