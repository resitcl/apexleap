import { cn } from '@/lib/utils'

/**
 * Colores reales de los cinturones: los únicos de la app que no salen de su paleta.
 */
const BELT_COLOR: Record<string, string> = {
  white: '#F2F2F2',
  gray: '#8A9099',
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
const BLACK = '#1A1A1A'

/** Su color y, en los infantiles de jiu-jitsu, el de la franja que lleva al centro («gray_white»). */
function colorsOf(belt: string): { color: string; center?: string } {
  if (belt.startsWith('black')) return { color: BLACK }
  if (BELT_COLOR[belt]) return { color: BELT_COLOR[belt] }
  const [base, center] = belt.split('_')
  return { color: BELT_COLOR[base] ?? '#888', center: center === 'black' ? BLACK : center && BELT_COLOR[center] }
}

/**
 * Dibujo del cinturón. Con `stripes` agrega la punta donde van los grados, que es propia del
 * jiu-jitsu: negra, o roja en el cinturón negro.
 */
export function Belt({ belt, stripes, label, small, large }: {
  belt: string
  stripes?: number
  /** Lo que oye un lector de pantalla. Sobra si al lado ya está escrito. */
  label?: string
  /** Para las filas de una lista. */
  small?: boolean
  /** Para el inicio del alumno, sobre el color de la academia. */
  large?: boolean
}) {
  const { color, center } = colorsOf(belt)
  const grades = Math.min(Math.max(stripes ?? 0, 0), 4)

  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={cn('flex overflow-hidden outline', large ? 'outline-2 outline-foreground/35' : '-outline-offset-1 outline-black/10 dark:outline-white/25', small ? 'h-3.5 w-14 shrink-0 rounded-sm' : large ? 'h-9 rounded-lg' : 'h-7 rounded-md')}
      style={{ backgroundColor: color }}
    >
      <span
        className={cn('flex-1 border-t-white/15 border-b-black/15 bg-clip-padding', small ? 'border-t-[5px] border-b-[5px]' : large ? 'border-t-[12px] border-b-[12px]' : 'border-t-[9px] border-b-[9px]')}
        style={{ backgroundColor: center }}
      />
      {stripes !== undefined && (
        <>
          <span
            className={cn('flex', small ? 'w-5.5 gap-0.5 px-1' : 'w-23 gap-2 px-3.5')}
            style={{ backgroundColor: belt.startsWith('black') ? BELT_COLOR.red_black : BLACK }}
          >
            {Array.from({ length: grades }, (_, i) => <span key={i} className={cn('bg-white', small ? 'w-0.5' : 'w-2')} />)}
          </span>
          <span className={small ? 'w-1' : 'w-3.5'} />
        </>
      )}
    </span>
  )
}
