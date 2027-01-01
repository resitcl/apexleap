import type { CSSProperties } from 'react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { initials } from '@/components/shell/ClubMark'
import { cn } from '@/lib/utils'

/** Matices que no se confunden con los de un estado. */
const HUES = [218, 185, 250, 300, 340, 110]

const hueOf = (name: string) => HUES[[...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7) % HUES.length]

/** Foto de una persona o, si no tiene, sus iniciales. Siempre acompaña a su nombre escrito. */
export function PersonAvatar({ name, photoUrl, className }: { name: string; photoUrl?: string | null; className?: string }) {
  return (
    <Avatar aria-hidden className={cn('size-8 shrink-0', className)}>
      {photoUrl && <AvatarImage src={photoUrl} alt="" className="object-cover" />}
      <AvatarFallback className="@container person-tint font-semibold" style={{ '--person': hueOf(name) } as CSSProperties}><span className="text-[38cqi] leading-none">{initials(name)}</span></AvatarFallback>
    </Avatar>
  )
}
