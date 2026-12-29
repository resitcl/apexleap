import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { initials } from '@/components/shell/ClubMark'
import { cn } from '@/lib/utils'

/** Foto de una persona o, si no tiene, sus iniciales. Siempre acompaña a su nombre escrito. */
export function PersonAvatar({ name, photoUrl, className }: { name: string; photoUrl?: string | null; className?: string }) {
  return (
    <Avatar aria-hidden className={cn('size-8 shrink-0', className)}>
      {photoUrl && <AvatarImage src={photoUrl} alt="" className="object-cover" />}
      <AvatarFallback className="bg-muted text-xs font-semibold text-muted-foreground">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}
