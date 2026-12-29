/**
 * Colores reales de los cinturones: los únicos del portal que no salen de la paleta de la app.
 */
export const BELT_COLOR: Record<string, string> = {
  white: '#F2F2F2',
  yellow: '#F5C518',
  white_yellow: '#F0D070',
  orange: '#F97316',
  yellow_green: '#84C92B',
  green: '#22C55E',
  green_blue: '#2D9E9E',
  blue: '#3B82F6',
  blue_adv: '#1D4ED8',
  blue_red: '#7E3AF2',
  purple: '#9333EA',
  brown: '#78340F',
  red: '#EF4444',
  red_black: '#B91C1C',
}
const BLACK_BELT = '#1A1A1A'

export function getBeltColor(belt: string): string {
  if (belt?.startsWith('black')) return BLACK_BELT
  return BELT_COLOR[belt] ?? '#888'
}

/**
 * Dibujo del cinturón. Con `stripes` agrega la punta donde van los grados, que es propia del
 * Jiu-Jitsu: negra, o roja en el cinturón negro.
 */
export function Belt({ belt, stripes, label }: { belt: string; stripes?: number; label: string }) {
  const grades = Math.min(Math.max(stripes ?? 0, 0), 4)

  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-7 overflow-hidden rounded-md outline -outline-offset-1 outline-black/10 dark:outline-white/25"
      style={{ backgroundColor: getBeltColor(belt) }}
    >
      <span className="flex-1 border-t-[9px] border-b-[9px] border-t-white/15 border-b-black/15" />
      {stripes !== undefined && (
        <>
          <span
            className="flex w-23 gap-2 px-3.5"
            style={{ backgroundColor: belt.startsWith('black') ? BELT_COLOR.red_black : BLACK_BELT }}
          >
            {Array.from({ length: grades }, (_, i) => <span key={i} className="w-2 bg-white" />)}
          </span>
          <span className="w-3.5" />
        </>
      )}
    </div>
  )
}
