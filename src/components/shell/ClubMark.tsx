import Image from 'next/image'
import { cn } from '@/lib/utils'

/** Logo del club o, si no tiene, sus iniciales sobre el color de marca. `large` es para las páginas de ingreso. */
export function ClubMark({ name, logoUrl, large = false }: { name: string; logoUrl: string | null; large?: boolean }) {
  const px = large ? 64 : 28
  const shape = cn('shrink-0', large ? 'size-16 rounded-2xl' : 'size-7 rounded-lg')
  if (logoUrl) {
    return <Image src={logoUrl} alt="" width={px} height={px} className={cn(shape, 'object-cover')} />
  }
  return (
    <span
      aria-hidden
      className={cn(shape, 'grid place-items-center bg-primary font-semibold text-primary-foreground', large ? 'text-2xl' : 'text-xs')}
    >
      {initials(name)}
    </span>
  )
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'AL'
}
