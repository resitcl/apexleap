import Image from 'next/image'
import { normalizeClubPrimary, primaryForegroundForHex } from '@/lib/club-branding'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: { px: 28, box: 'size-7 rounded-lg', text: 'text-xs' },
  menu: { px: 36, box: 'size-9 rounded-[0.7rem]', text: 'text-sm' },
  md: { px: 48, box: 'size-12 rounded-xl', text: 'text-lg' },
  lg: { px: 64, box: 'size-16 rounded-2xl', text: 'text-2xl' },
}

/**
 * Logo del club o, si no tiene, sus iniciales. Dentro de un club el fondo ya es su color de marca;
 * `color` es para las pantallas que muestran varios clubes a la vez.
 */
export function ClubMark({ name, logoUrl, size = 'sm', color }: {
  name: string
  logoUrl: string | null
  size?: keyof typeof SIZES
  color?: string | null
}) {
  const { px, box, text } = SIZES[size]
  if (logoUrl) {
    return <Image src={logoUrl} alt="" width={px} height={px} className={cn('shrink-0 object-cover', box)} />
  }
  const own = color !== undefined && normalizeClubPrimary(color)
  return (
    <span
      aria-hidden
      style={own ? { backgroundColor: own, color: primaryForegroundForHex(own) } : undefined}
      className={cn('grid shrink-0 place-items-center bg-primary font-semibold text-primary-foreground', box, text)}
    >
      {initials(name)}
    </span>
  )
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'AL'
}
